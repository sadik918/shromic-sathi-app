/**
 * Server-only Xona (জোনা) AI Assistant configuration & grounded reply handler.
 * Secrets stay strictly server-side (never returned unmasked, never bundled to client).
 * Uses Node.js built-ins only — zero new npm packages.
 */
import crypto from 'crypto';
import { decodeTtsAudioResponse, normalizePlayableAudioPayload } from './xonaTts.ts';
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
  XONA_KNOWLEDGE_VERSION,
  XONA_MAX_HISTORY_TURNS,
  XONA_PRIMARY_MODEL,
  XONA_UNKNOWN_REPLY_BN,
  XONA_UNKNOWN_REPLY_EN,
  normalizeXonaAdminKnowledgeNote,
  XONA_VOICE_OPTIONS,
  XONA_WORKER_DETAILED_MAX_TOKENS,
  XONA_WORKER_DOWN_REPLY_BN,
  XONA_WORKER_DOWN_REPLY_EN,
  XONA_WORKER_MAX_TOKENS,
  XONA_WORKER_MODELS,
  answerXonaFromInAppGuide,
  buildXonaBanglaFallback,
  buildXonaNaturalConversationReply,
  buildXonaTabContext,
  buildXonaWorkerSystemPrompt,
  coerceShortXonaReply,
  fetchWithXonaRetry,
  getHardcodedOvertimeRateAnswer,
  hasBengaliScript,
  isEnglishReplyToBanglaInput,
  isRawXonaTechError,
  isXonaDetailedRequest,
  isXonaQuestionAboutTab,
  normalizeTextForXonaTts,
  sanitizeXonaErrorForUser,
  sanitizeXonaWorkerReply,
  splitMultiPartXonaQuestion,
  type XonaActiveSubTabs,
  type XonaAdminStatus,
  type XonaConversationTurn,
  type XonaPanelContext,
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
  action: 'config_updated' | 'connection_tested' | 'chat_answered' | 'tts_synthesized';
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
  knowledgeNote: string;
  knowledgeVersion: string;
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
    knowledgeNote: normalizeXonaAdminKnowledgeNote(process.env.XONA_KNOWLEDGE_NOTE || ''),
    knowledgeVersion: XONA_KNOWLEDGE_VERSION,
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
    knowledgeNote: state.config.knowledgeNote || '',
    knowledgeVersion: state.config.knowledgeVersion || XONA_KNOWLEDGE_VERSION,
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
    knowledgeNote: state.config.knowledgeNote || '',
    knowledgeVersion: state.config.knowledgeVersion || XONA_KNOWLEDGE_VERSION,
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
    knowledgeNote?: unknown;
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

  if (typeof payload.knowledgeNote === 'string') {
    cfg.knowledgeNote = normalizeXonaAdminKnowledgeNote(payload.knowledgeNote);
    cfg.knowledgeVersion = XONA_KNOWLEDGE_VERSION;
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
    subTabs?: XonaActiveSubTabs;
    panelContext?: XonaPanelContext;
    lang: 'bn' | 'en';
    inputType?: XonaInputType;
    eventId?: string;
    userId?: string | null;
    userEmail?: string | null;
    skipLocalGuide?: boolean;
    maxRetries?: number;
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
  const isMultiPartQuestion = splitMultiPartXonaQuestion(input.question).length >= 2;
  const hardcodedOtReply = isMultiPartQuestion
    ? null
    : getHardcodedOvertimeRateAnswer(
        input.question,
        input.lang === 'en' ? 'en' : 'bn'
      );
  if (hardcodedOtReply) {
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
      reply: hardcodedOtReply,
      matchedTabId: 'overtime',
      isUnknown: false,
      source: 'in_app_guide',
      retriedCount: 0,
    };
  }

  const naturalSmallTalk = isMultiPartQuestion
    ? null
    : buildXonaNaturalConversationReply({
        message: input.question,
        history: Array.isArray(input.history) ? input.history : [],
        activeTab: input.activeTab,
        moreSubView: input.moreSubView,
        subTabs: input.subTabs,
        panelContext: input.panelContext,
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

  const local = answerXonaFromInAppGuide({
    ...input,
    subTabs: input.subTabs || input.panelContext?.subTabs,
    panelContext: input.panelContext,
    adminNote: state.config.knowledgeNote,
  });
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
          .slice(-XONA_MAX_HISTORY_TURNS)
          .map((t) => ({ role: t.role, text: t.text.trim().slice(0, 500) }))
      : [];
    const detailed = isXonaDetailedRequest(input.question);
    const maxTokens = detailed ? XONA_WORKER_DETAILED_MAX_TOKENS : XONA_WORKER_MAX_TOKENS;
    const safeUserSummary =
      typeof input.userSummary === 'string' ? input.userSummary.trim().slice(0, 720) : '';
    const askingAboutTab = isXonaQuestionAboutTab(
      input.question,
      input.activeTab,
      input.moreSubView,
      input.subTabs
    );
    const safeSystemPrompt =
      typeof input.systemPrompt === 'string' && input.systemPrompt.trim()
        ? input.systemPrompt.trim().slice(0, 3400)
        : buildXonaWorkerSystemPrompt({
            lang: input.lang,
            activeTab: input.activeTab,
            moreSubView: input.moreSubView,
            subTabs: input.subTabs,
            panelContext: askingAboutTab ? input.panelContext : undefined,
            userSummary: safeUserSummary,
            detailed,
            adminNote: state.config.knowledgeNote,
            question: input.question,
            includeTabContext: askingAboutTab,
          }).slice(0, 3400);

    const tabContext = askingAboutTab
      ? buildXonaTabContext(
          input.activeTab,
          input.moreSubView,
          input.subTabs,
          input.panelContext
        )
      : undefined;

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
          strictBangla: input.lang === 'bn',
          maxTokens,
          max_output_tokens: maxTokens,
          model,
          fallbackModel: XONA_FALLBACK_MODEL,
          workerVersion: 3,
          activeTab: input.activeTab,
          ...(input.moreSubView ? { moreSubView: input.moreSubView } : {}),
          ...(input.subTabs ? { subTabs: input.subTabs } : {}),
          ...(askingAboutTab && input.panelContext ? { panelContext: input.panelContext } : {}),
          ...(askingAboutTab && tabContext ? { tabContext } : {}),
          ...(sanitizedHistory.length > 0 ? { history: sanitizedHistory } : {}),
          ...(safeUserSummary ? { userSummary: safeUserSummary } : {}),
          systemPrompt: safeSystemPrompt,
        }),
      maxRetries:
        typeof input.maxRetries === 'number'
          ? Math.max(0, input.maxRetries)
          : XONA_DEFAULT_MAX_RETRIES,
      retryDelaysMs: input.retryDelaysMs ?? XONA_DEFAULT_RETRY_DELAYS_MS,
      timeoutMs: input.timeoutMs ?? 9000,
    });

    if (fetchRes.response && fetchRes.response.ok) {
      const data = (await fetchRes.response.json().catch(() => ({}))) as {
        reply?: string;
        model?: string;
      };
      if (typeof data.reply === 'string' && data.reply.trim()) {
        const lookedLikeError = isRawXonaTechError(data.reply.trim());
        if (!lookedLikeError) {
          let finalReply = data.reply.trim();

          // Prompt 75: Never show an English reply when input/session expects Bangla; regenerate once in Bangla.
          if (isEnglishReplyToBanglaInput(finalReply, input.lang)) {
            let regenerated = '';
            try {
              const regenResp = await fetch(`${workerUrl}/xona/chat`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Accept: 'application/json',
                },
                body: JSON.stringify({
                  message: `নিচের উত্তরটি সহজ, আন্তরিক ও ছোট বাংলায় (২-৩ লাইনে) লিখে দিন — ইংরেজি লিখবেন না:\n"${finalReply.slice(0, 320)}"\nমূল প্রশ্ন: ${input.question.slice(0, 260)}`,
                  lang: 'bn',
                  strictBangla: true,
                  maxTokens,
                  max_output_tokens: maxTokens,
                  model:
                    typeof data.model === 'string' && data.model.trim()
                      ? data.model.trim()
                      : fetchRes.usedModel || XONA_PRIMARY_MODEL,
                  fallbackModel: XONA_FALLBACK_MODEL,
                  workerVersion: 3,
                  activeTab: input.activeTab,
                  systemPrompt: `${safeSystemPrompt}\nCRITICAL: Previous draft was in English. Respond ONLY in warm, conversational Bangladeshi Bangla (2-3 short lines). ZERO English sentences.`,
                }),
                signal: AbortSignal.timeout(input.timeoutMs ?? 9000),
              });
              if (regenResp.ok) {
                const regenJson = (await regenResp.json().catch(() => ({}))) as { reply?: string };
                if (typeof regenJson.reply === 'string' && regenJson.reply.trim()) {
                  const cand = regenJson.reply.trim();
                  const candIsErr = isRawXonaTechError(cand);
                  if (!candIsErr && (hasBengaliScript(cand) || !isEnglishReplyToBanglaInput(cand, 'bn'))) {
                    regenerated = cand;
                  }
                }
              }
            } catch {
              // Fall back cleanly to guaranteed Bangla fallback below
            }
            finalReply =
              regenerated ||
              buildXonaBanglaFallback(input.question, input.activeTab, input.moreSubView);
          }

          finalReply = sanitizeXonaWorkerReply(finalReply, input.lang);
          finalReply = coerceShortXonaReply(finalReply, detailed);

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
            reply: finalReply,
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

// =============================================================================
// Prompt 72: Server / Worker TTS Route (POST /xona/tts -> Gemini Flash TTS)
// =============================================================================

export const XONA_TTS_CONTENT_PRIMARY_MODEL = 'gemini-2.5-flash-preview-tts';
export const XONA_TTS_CONTENT_FALLBACK_MODEL = 'gemini-3.1-flash-tts-preview';
export const XONA_TTS_PRIMARY_MODEL = 'gemini-3.8-flash-tts';
export const XONA_TTS_FALLBACK_MODEL = 'gemini-3.8-flash-lite-tts';
const ttsModelCooldownUntil = new Map<string, number>();

interface CachedServerTtsAudio {
  buffer: Buffer;
  mimeType: string;
  source: 'worker' | 'gemini_tts';
  createdAt: number;
}

const XONA_SERVER_TTS_CACHE = new Map<string, CachedServerTtsAudio>();
const XONA_SERVER_TTS_CACHE_MAX = 120;
const XONA_SERVER_TTS_CACHE_TTL_MS = 30 * 60 * 1000;
let workerTtsNotImplementedUntil = 0;

export function clearXonaServerTtsCache(): void {
  XONA_SERVER_TTS_CACHE.clear();
  workerTtsNotImplementedUntil = 0;
}

export interface XonaAudioAiClient {
  interactions: {
    create: (params: Record<string, unknown>) => Promise<unknown>;
  };
}

export interface XonaContentTtsClient {
  models: {
    generateContent: (params: Record<string, unknown>) => Promise<unknown>;
  };
}

export type XonaSynthesizeTtsResult =
  | {
      ok: true;
      audioBuffer: Buffer;
      mimeType: string;
      source: 'worker' | 'gemini_tts' | 'cache';
      spokenText: string;
      model?: string;
    }
  | {
      ok: false;
      status: number;
      error: string;
      reason?: string;
    };

function getServerTtsCached(key: string): CachedServerTtsAudio | null {
  const hit = XONA_SERVER_TTS_CACHE.get(key);
  if (!hit) return null;
  if (Date.now() - hit.createdAt > XONA_SERVER_TTS_CACHE_TTL_MS) {
    XONA_SERVER_TTS_CACHE.delete(key);
    return null;
  }
  const normalized = normalizePlayableAudioPayload(new Uint8Array(hit.buffer), hit.mimeType);
  const healed: CachedServerTtsAudio = {
    ...hit,
    buffer: Buffer.from(normalized.bytes),
    mimeType: normalized.mimeType,
  };
  XONA_SERVER_TTS_CACHE.delete(key);
  XONA_SERVER_TTS_CACHE.set(key, healed);
  return healed;
}

function setServerTtsCached(key: string, entry: CachedServerTtsAudio): void {
  if (XONA_SERVER_TTS_CACHE.size >= XONA_SERVER_TTS_CACHE_MAX) {
    const oldest = XONA_SERVER_TTS_CACHE.keys().next().value;
    if (oldest) XONA_SERVER_TTS_CACHE.delete(oldest);
  }
  XONA_SERVER_TTS_CACHE.set(key, entry);
}

async function decodeServerWorkerAudioResponse(
  resp: Response
): Promise<{ buffer: Buffer; mimeType: string } | null> {
  const decoded = await decodeTtsAudioResponse(resp);
  if (!decoded || decoded.bytes.byteLength <= 64) return null;
  return {
    buffer: Buffer.from(decoded.bytes),
    mimeType: decoded.mimeType,
  };
}

/**
 * Generates soft polite female জোনা (Xona) speech audio:
 * 1. Serves cached short/common phrases immediately
 * 2. Calls Worker POST /xona/tts { text, lang } if configured and responsive
 * 3. Falls back seamlessly to Gemini Flash TTS (gemini-3.8-flash-lite-tts -> gemini-3.8-flash-tts)
 */
export async function synthesizeXonaSpeech(
  state: XonaRuntimeState,
  input: {
    text: string;
    lang: 'bn' | 'en';
    workerUrl?: string;
    contentAi?: XonaContentTtsClient | null;
    audioAi?: XonaAudioAiClient | null;
    bypassCooldown?: boolean;
  }
): Promise<XonaSynthesizeTtsResult> {
  const spokenText = normalizeTextForXonaTts(String(input.text || ''), input.lang).slice(0, 750);
  if (!spokenText) {
    return { ok: false, status: 400, error: 'TEXT_REQUIRED', reason: 'empty' };
  }

  const cacheKey = `${input.lang}:${spokenText}`;
  const cached = getServerTtsCached(cacheKey);
  if (cached) {
    return {
      ok: true,
      audioBuffer: cached.buffer,
      mimeType: cached.mimeType,
      source: 'cache',
      spokenText,
    };
  }

  const rawWorker = (input.workerUrl || state.config.apiBaseUrl || XONA_DEFAULT_WORKER_URL).trim();
  const cleanWorker =
    rawWorker && isSafeHttpsGatewayUrl(rawWorker) ? rawWorker.replace(/\/+$/, '') : '';
  let lastFailureReason = '';

  // Step 1: Try Cloudflare Worker POST /xona/tts { text, lang }
  if (cleanWorker && (input.bypassCooldown || Date.now() > workerTtsNotImplementedUntil)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json, audio/wav, audio/mpeg',
      };
      if (state.config.connectionKey) {
        headers.Authorization = `Bearer ${state.config.connectionKey}`;
      }
      const resp = await fetch(`${cleanWorker}/xona/tts`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ text: spokenText, lang: input.lang }),
        signal: controller.signal,
      });
      if (resp.ok) {
        const decoded = await decodeServerWorkerAudioResponse(resp);
        if (decoded) {
          if (spokenText.length <= 260) {
            setServerTtsCached(cacheKey, {
              buffer: decoded.buffer,
              mimeType: decoded.mimeType,
              source: 'worker',
              createdAt: Date.now(),
            });
          }
          return {
            ok: true,
            audioBuffer: decoded.buffer,
            mimeType: decoded.mimeType,
            source: 'worker',
            spokenText,
          };
        }
        lastFailureReason = 'invalid_audio_payload';
        pushAudit(state, {
          action: 'tts_synthesized',
          actorUid: 'worker_external',
          outcome: 'error',
          summaryBn: `জোনা TTS Worker অডিও ডেটা পাওয়া যায়নি (অবস্থা: ${resp.status})।`,
          summaryEn: `Xona TTS Worker returned invalid audio payload (status: ${resp.status}).`,
        });
      } else {
        lastFailureReason = `worker_http_${resp.status}`;
        pushAudit(state, {
          action: 'tts_synthesized',
          actorUid: 'worker_external',
          outcome: 'error',
          summaryBn: `জোনা TTS Worker ত্রুটি (অবস্থা: ${resp.status})।`,
          summaryEn: `Xona TTS Worker error (status: ${resp.status}).`,
        });
        if (
          resp.status === 404 ||
          resp.status === 405 ||
          resp.status === 501 ||
          resp.status === 502 ||
          resp.status === 503 ||
          resp.status === 504
        ) {
          workerTtsNotImplementedUntil = Date.now() + 10 * 60_000;
        }
      }
    } catch {
      lastFailureReason = 'worker_timeout';
      workerTtsNotImplementedUntil = Date.now() + 10 * 60_000;
      pushAudit(state, {
        action: 'tts_synthesized',
        actorUid: 'worker_external',
        outcome: 'error',
        summaryBn: 'জোনা TTS Worker সময় শেষ হয়েছে (timeout)।',
        summaryEn: 'Xona TTS Worker request timed out.',
      });
      // Fall through cleanly to Gemini TTS fallback
    } finally {
      clearTimeout(timer);
    }
  }

  // Step 2: Gemini generateContent TTS (gemini-2.5-flash-preview-tts -> gemini-3.1-flash-tts-preview)
  // Both verified returning playable 24kHz PCM audio in ~2.5-3.4s without hitting 3.8 Free Tier 10/day cap.
  if (input.contentAi) {
    const callContentTtsModel = async (model: string): Promise<XonaSynthesizeTtsResult | null> => {
      if ((ttsModelCooldownUntil.get(model) || 0) > Date.now()) {
        return null;
      }
      try {
        const promptText =
          input.lang === 'bn'
            ? `Read the following Bangla text aloud warmly, politely, and clearly in a soft young Bangladeshi female voice:\n${spokenText}`
            : `Read the following English text aloud warmly, politely, and clearly in a soft female voice:\n${spokenText}`;
        const resp = (await Promise.race([
          input.contentAi!.models.generateContent({
            model,
            contents: [{ parts: [{ text: promptText }] }],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: 'Kore' },
                },
              },
            },
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('TTS_MODEL_TIMEOUT')), 11_000)
          ),
        ])) as {
          candidates?: Array<{
            content?: {
              parts?: Array<{
                inlineData?: { data?: string; mimeType?: string };
              }>;
            };
          }>;
        };

        const part = resp?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        if (typeof part?.data === 'string' && part.data.trim().length > 0) {
          const rawBuf = Buffer.from(part.data, 'base64');
          if (rawBuf.length > 64) {
            const normalized = normalizePlayableAudioPayload(
              new Uint8Array(rawBuf),
              part.mimeType || 'audio/L16;codec=pcm;rate=24000'
            );
            const buffer = Buffer.from(normalized.bytes);
            const mimeType = normalized.mimeType;
            if (spokenText.length <= 260) {
              setServerTtsCached(cacheKey, {
                buffer,
                mimeType,
                source: 'gemini_tts',
                createdAt: Date.now(),
              });
            }
            return {
              ok: true,
              audioBuffer: buffer,
              mimeType,
              source: 'gemini_tts',
              spokenText,
              model,
            };
          }
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err || '');
        if (/429|rate\s*limit|quota/i.test(msg)) {
          ttsModelCooldownUntil.set(model, Date.now() + 10 * 60_000);
          lastFailureReason = 'quota_429';
        } else if (/TIMEOUT/i.test(msg)) {
          lastFailureReason = 'timeout';
        } else if (!lastFailureReason) {
          lastFailureReason = 'tts_model_error';
        }
      }
      return null;
    };

    const contentResult = await new Promise<XonaSynthesizeTtsResult | null>((resolve) => {
      let settled = false;
      let fallbackStarted = false;
      let primaryDone = false;
      let fallbackDone = false;
      let hedgeTimer: ReturnType<typeof setTimeout> | null = null;

      const maybeResolveNull = () => {
        if (!settled && primaryDone && fallbackDone) {
          settled = true;
          if (hedgeTimer) clearTimeout(hedgeTimer);
          resolve(null);
        }
      };

      const startFallback = () => {
        if (fallbackStarted || settled) return;
        fallbackStarted = true;
        if ((ttsModelCooldownUntil.get(XONA_TTS_CONTENT_FALLBACK_MODEL) || 0) > Date.now()) {
          fallbackDone = true;
          maybeResolveNull();
          return;
        }
        void callContentTtsModel(XONA_TTS_CONTENT_FALLBACK_MODEL).then((res) => {
          fallbackDone = true;
          if (settled) return;
          if (res?.ok) {
            settled = true;
            if (hedgeTimer) clearTimeout(hedgeTimer);
            resolve(res);
          } else {
            maybeResolveNull();
          }
        });
      };

      if ((ttsModelCooldownUntil.get(XONA_TTS_CONTENT_PRIMARY_MODEL) || 0) > Date.now()) {
        primaryDone = true;
        startFallback();
        return;
      }

      hedgeTimer = setTimeout(startFallback, 350);

      void callContentTtsModel(XONA_TTS_CONTENT_PRIMARY_MODEL).then((res) => {
        primaryDone = true;
        if (settled) return;
        if (res?.ok) {
          settled = true;
          if (hedgeTimer) clearTimeout(hedgeTimer);
          resolve(res);
        } else if (!fallbackStarted) {
          if (hedgeTimer) clearTimeout(hedgeTimer);
          startFallback();
        } else {
          maybeResolveNull();
        }
      });
    });

    if (contentResult?.ok) {
      return contentResult;
    }
  }

  // Step 2: Gemini Flash TTS (v1beta audioAi Interactions API per speech_and_audio.md)
  if (input.audioAi) {
    const style =
      input.lang === 'bn'
        ? 'Warm, soft, polite young Bangladeshi female voice named জোনা (Xona). Speak clear natural conversational Bengali with gentle sentence pauses and accurate Bangla pronunciation of numbers, taka amounts, and dates.'
        : 'Warm, soft, polite female voice named Xona. Speak clear friendly conversational English at a steady natural pace.';

    const callTtsModel = async (model: string): Promise<XonaSynthesizeTtsResult | null> => {
      if ((ttsModelCooldownUntil.get(model) || 0) > Date.now()) {
        return null;
      }
      try {
        const interaction = (await Promise.race([
          input.audioAi!.interactions.create({
            model,
            input: [
              {
                type: 'text',
                text: spokenText,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style,
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: [
                {
                  language: input.lang === 'bn' ? 'bn-BD' : 'en-US',
                  voice: 'Kore',
                },
              ],
            },
            store: false,
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('TTS_MODEL_TIMEOUT')), 12_000)
          ),
        ])) as { output_audio?: { data?: string; mime_type?: string } };

        const audioData = interaction?.output_audio?.data;
        if (typeof audioData === 'string' && audioData.trim().length > 0) {
          const rawBuf = Buffer.from(audioData, 'base64');
          if (rawBuf.length > 64) {
            const normalized = normalizePlayableAudioPayload(
              new Uint8Array(rawBuf),
              interaction?.output_audio?.mime_type || 'audio/wav'
            );
            const buffer = Buffer.from(normalized.bytes);
            const mimeType = normalized.mimeType;
            if (spokenText.length <= 260) {
              setServerTtsCached(cacheKey, {
                buffer,
                mimeType,
                source: 'gemini_tts',
                createdAt: Date.now(),
              });
            }
            return {
              ok: true,
              audioBuffer: buffer,
              mimeType,
              source: 'gemini_tts',
              spokenText,
              model,
            };
          }
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err || '');
        if (/429|rate\s*limit|quota/i.test(msg)) {
          ttsModelCooldownUntil.set(model, Date.now() + 10 * 60_000);
          lastFailureReason = 'quota_429';
        } else if (/TIMEOUT/i.test(msg)) {
          lastFailureReason = 'timeout';
        } else if (!lastFailureReason) {
          lastFailureReason = 'tts_model_error';
        }
      }
      return null;
    };

    const hedgedResult = await new Promise<XonaSynthesizeTtsResult | null>((resolve) => {
      let settled = false;
      let fallbackStarted = false;
      let primaryDone = false;
      let fallbackDone = false;
      let hedgeTimer: ReturnType<typeof setTimeout> | null = null;

      const maybeResolveNull = () => {
        if (!settled && primaryDone && fallbackDone) {
          settled = true;
          if (hedgeTimer) clearTimeout(hedgeTimer);
          resolve(null);
        }
      };

      const startFallback = () => {
        if (fallbackStarted || settled) return;
        fallbackStarted = true;
        if ((ttsModelCooldownUntil.get(XONA_TTS_FALLBACK_MODEL) || 0) > Date.now()) {
          fallbackDone = true;
          maybeResolveNull();
          return;
        }
        void callTtsModel(XONA_TTS_FALLBACK_MODEL).then((res) => {
          fallbackDone = true;
          if (settled) return;
          if (res?.ok) {
            settled = true;
            if (hedgeTimer) clearTimeout(hedgeTimer);
            resolve(res);
          } else {
            maybeResolveNull();
          }
        });
      };

      hedgeTimer = setTimeout(startFallback, 5500);

      void callTtsModel(XONA_TTS_PRIMARY_MODEL).then((res) => {
        primaryDone = true;
        if (settled) return;
        if (res?.ok) {
          settled = true;
          if (hedgeTimer) clearTimeout(hedgeTimer);
          resolve(res);
        } else if (!fallbackStarted) {
          if (hedgeTimer) clearTimeout(hedgeTimer);
          startFallback();
        } else {
          maybeResolveNull();
        }
      });
    });

    if (hedgedResult?.ok) {
      return hedgedResult;
    }
  }

  return {
    ok: false,
    status: 503,
    error: 'TTS_UNAVAILABLE',
    reason: lastFailureReason || 'http_503',
  };
}

