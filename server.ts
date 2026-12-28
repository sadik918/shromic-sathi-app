import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import {
  buildAdminStatus,
  buildPublicConfig,
  cancelPaymentSession,
  createPaymentSession,
  getDefaultPayVerifyState,
  getUserPayments,
  processPayVerifyWebhook,
  submitSessionTrx,
  testPayVerifyConnection,
  updateAdminConfig,
  verifyFirebaseBearerToken,
} from './src/utils/payverifyServer.ts';
import {
  buildPayVerifyReceiptHtml,
  isSafeHttpsGatewayUrl,
  type PayVerifyMethodKey,
} from './src/utils/payverify.ts';
import {
  buildXonaAdminStatus,
  buildXonaAnalyticsResponse,
  buildXonaHealthResponse,
  buildXonaPublicConfig,
  generateXonaReply,
  getDefaultXonaState,
  recordXonaUsageEvent,
  synthesizeXonaSpeech,
  testXonaConnection,
  updateXonaAdminConfig,
  type XonaAudioAiClient,
  type XonaContentTtsClient,
} from './src/utils/xonaServer.ts';
import {
  XONA_FAST_MAX_RETRIES,
  XONA_MAX_HISTORY_TURNS,
  XONA_WORKER_DETAILED_MAX_TOKENS,
  XONA_OWN_DATA_ONLY_REPLY_BN,
  XONA_OWN_DATA_ONLY_REPLY_EN,
  XONA_WORKER_FAST_TIMEOUT_MS,
  XONA_WORKER_MAX_TOKENS,
  buildXonaBanglaFallback,
  buildXonaWorkerSystemPrompt,
  coerceShortXonaReply,
  hasBengaliScript,
  isEnglishReplyToBanglaInput,
  isOtherUserDataRequest,
  isXonaDetailedRequest,
  type XonaActiveSubTabs,
  type XonaConversationTurn,
  type XonaPanelContext,
} from './src/utils/xonaGuide.ts';
import {
  buildExtraIntegrationAdminStatus,
  buildIntegrationsHubOverview,
  buildPublicIntegrationsStatus,
  disconnectExtraIntegration,
  disconnectPayVerifyState,
  disconnectXonaState,
  getDefaultIntegrationsHubState,
  testExtraIntegrationConnection,
  updateExtraIntegrationAdminConfig,
} from './src/utils/integrationsHubServer.ts';
import {
  isExtraIntegrationId,
  isRealIntegrationId,
} from './src/utils/integrationsHub.ts';

dotenv.config();

// Dedicated v1beta audioAi client for Gemini Flash TTS (speech_and_audio.md)
const VALID_GEMINI_AUDIO_KEY =
  process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ? process.env.GEMINI_API_KEY
    : '';
const audioAi: GoogleGenAI | null = VALID_GEMINI_AUDIO_KEY
  ? new GoogleGenAI({
      apiKey: VALID_GEMINI_AUDIO_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;
const ttsContentAi: GoogleGenAI | null = VALID_GEMINI_AUDIO_KEY
  ? new GoogleGenAI({
      apiKey: VALID_GEMINI_AUDIO_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NO_CACHE_EXACT_PATHS = new Set([
  '/',
  '/index.html',
  '/sw.js',
  '/alarm-sw-helper.js',
  '/manifest.webmanifest',
]);

function resolveStaticCachePolicy(urlPath: string): 'no-cache' | 'immutable' | 'default' {
  const cleanPath = (urlPath || '/').split('?')[0].split('#')[0].trim() || '/';
  if (NO_CACHE_EXACT_PATHS.has(cleanPath)) {
    return 'no-cache';
  }
  if (cleanPath.startsWith('/assets/')) {
    return 'immutable';
  }
  return 'default';
}

// 1x1 Emerald PNG fallback buffer for PWA icons so browsers receive valid image/png
const EMERALD_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const EMERALD_PNG_BUFFER = Buffer.from(EMERALD_PNG_BASE64, 'base64');

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(
    express.json({
      limit: '8mb',
      verify: (req: express.Request & { rawBody?: string }, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );

  // Serve real compressed PNG icons from dist/ or public/ (fallback to 1x1 PNG only if missing)
  const pngIconPaths = [
    '/pwa-192x192.png',
    '/pwa-512x512.png',
    '/pwa-maskable-512x512.png',
    '/apple-touch-icon.png',
  ];
  for (const iconPath of pngIconPaths) {
    app.get(iconPath, (_req, res) => {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      const fileName = iconPath.replace(/^\//, '');
      const distCandidate = path.join(__dirname, 'dist', fileName);
      const publicCandidate = path.join(__dirname, 'public', fileName);
      if (fs.existsSync(distCandidate)) {
        res.sendFile(distCandidate);
        return;
      }
      if (fs.existsSync(publicCandidate)) {
        res.sendFile(publicCandidate);
        return;
      }
      res.send(EMERALD_PNG_BUFFER);
    });
  }

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timezone: 'Asia/Dhaka' });
  });

  // =========================================================================
  // PayVerify Subscription Payment API (Server-side only secrets & webhooks)
  // =========================================================================
  const payverifyState = getDefaultPayVerifyState();

  // Public non-secret configuration (NEVER returns Store ID, API key, or Webhook Secret)
  app.get('/api/payverify/public-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, config: buildPublicConfig(payverifyState) });
  });

  // Admin: Read masked PayVerify status + recent audit logs (Super Admin only)
  app.get('/api/admin/payverify/config', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন PayVerify কী দেখতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can view PayVerify keys.',
      });
      return;
    }
    res.json({
      ok: true,
      status: buildAdminStatus(payverifyState),
      auditLogs: payverifyState.auditLogs.slice(0, 30),
    });
  });

  // Admin: Save PayVerify settings & payment methods (secrets masked on response)
  app.put('/api/admin/payverify/config', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন PayVerify সেটিংস পরিবর্তন করতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can modify PayVerify settings.',
      });
      return;
    }
    const result = updateAdminConfig(payverifyState, authUser.uid, req.body || {});
    if (!result.ok) {
      res.status(400).json({ ok: false, error: 'INVALID_CONFIG', messageBn: result.errorBn, messageEn: result.errorEn });
      return;
    }
    res.json({
      ok: true,
      status: result.status,
      auditLogs: payverifyState.auditLogs.slice(0, 30),
    });
  });

  // Admin: Real connection test against configured PayVerify API Base URL
  app.post('/api/admin/payverify/test', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন সংযোগ পরীক্ষা চালাতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can test gateway connections.',
      });
      return;
    }
    const status = await testPayVerifyConnection(payverifyState, authUser.uid);
    res.json({
      ok: status.lastTestStatus === 'ok',
      status,
      auditLogs: payverifyState.auditLogs.slice(0, 30),
    });
  });

  // User: Create PayVerify payment session (amount = plan price, orderId = user+plan+time)
  app.post('/api/payverify/session', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({
        ok: false,
        error: 'AUTH_REQUIRED',
        messageBn: 'পেমেন্ট শুরু করতে অনুগ্রহ করে লগইন করুন।',
      });
      return;
    }
    const body = req.body || {};
    const result = createPaymentSession(payverifyState, {
      userId: authUser.uid,
      userEmail: authUser.email,
      planId: String(body.planId || ''),
      planNameBn: String(body.planNameBn || body.planId || ''),
      planNameEn: String(body.planNameEn || body.planId || ''),
      billingCycle: body.billingCycle === 'yearly' ? 'yearly' : 'monthly',
      originalAmountBdt: Number(body.originalAmountBdt ?? body.amountBdt ?? 0),
      discountAmountBdt: Number(body.discountAmountBdt ?? 0),
      amountBdt: Number(body.amountBdt ?? 0),
      couponCode: typeof body.couponCode === 'string' ? body.couponCode : null,
      isRenewal: Boolean(body.isRenewal),
    });
    if (!result.ok) {
      res.status(result.statusCode).json({
        ok: false,
        error: 'SESSION_FAILED',
        messageBn: result.errorBn,
        messageEn: result.errorEn,
      });
      return;
    }
    res.status(201).json({ ok: true, session: result.session });
  });

  // User: Get single session status (owner only)
  app.get('/api/payverify/session/:sessionId', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'AUTH_REQUIRED', messageBn: 'লগইন প্রয়োজন।' });
      return;
    }
    const session = payverifyState.sessions.get(req.params.sessionId);
    if (!session) {
      res.status(404).json({ ok: false, error: 'NOT_FOUND', messageBn: 'সেশন পাওয়া যায়নি।' });
      return;
    }
    if (session.userId !== authUser.uid && !authUser.isAdmin) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN', messageBn: 'অনুমতি নেই।' });
      return;
    }
    if (session.status === 'created' && Date.parse(session.expiresAt) < Date.now()) {
      session.status = 'expired';
      payverifyState.sessions.set(session.sessionId, session);
    }
    res.json({ ok: true, session });
  });

  // User: Submit sender number + TrxID -> ALWAYS sets "pending_verification" ("যাচাই চলছে") ONLY
  app.post('/api/payverify/session/:sessionId/submit-trx', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'AUTH_REQUIRED', messageBn: 'লগইন প্রয়োজন।' });
      return;
    }
    const body = req.body || {};
    const method = String(body.selectedMethod || '') as PayVerifyMethodKey;
    const result = submitSessionTrx(payverifyState, {
      sessionId: req.params.sessionId,
      userId: authUser.uid,
      selectedMethod: method,
      senderPhone: String(body.senderPhone || ''),
      transactionId: String(body.transactionId || ''),
    });
    if (!result.ok) {
      res.status(result.statusCode).json({
        ok: false,
        error: 'TRX_SUBMIT_FAILED',
        messageBn: result.errorBn,
        messageEn: result.errorEn,
      });
      return;
    }
    res.json({ ok: true, session: result.session });
  });

  // User: Cancel active payment session
  app.post('/api/payverify/session/:sessionId/cancel', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'AUTH_REQUIRED', messageBn: 'লগইন প্রয়োজন।' });
      return;
    }
    const result = cancelPaymentSession(payverifyState, req.params.sessionId, authUser.uid);
    if (!result.ok) {
      res.status(result.statusCode).json({
        ok: false,
        error: 'CANCEL_FAILED',
        messageBn: result.errorBn,
        messageEn: result.errorEn,
      });
      return;
    }
    res.json({ ok: true, session: result.session });
  });

  // User: Real payment history & verified subscription state
  app.get('/api/payverify/my-payments', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'AUTH_REQUIRED', messageBn: 'লগইন প্রয়োজন।' });
      return;
    }
    const data = getUserPayments(payverifyState, authUser.uid);
    res.json({ ok: true, ...data });
  });

  // User: Download verified receipt HTML slip
  app.get('/api/payverify/receipt/:sessionId', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser) {
      res.status(401).json({ ok: false, error: 'AUTH_REQUIRED', messageBn: 'লগইন প্রয়োজন।' });
      return;
    }
    const session = payverifyState.sessions.get(req.params.sessionId);
    if (!session || session.status !== 'verified') {
      res.status(404).json({ ok: false, error: 'RECEIPT_UNAVAILABLE', messageBn: 'যাচাইকৃত রসিদ পাওয়া যায়নি।' });
      return;
    }
    if (session.userId !== authUser.uid && !authUser.isAdmin) {
      res.status(403).json({ ok: false, error: 'FORBIDDEN', messageBn: 'অনুমতি নেই।' });
      return;
    }
    const lang = req.query.lang === 'en' ? 'en' : 'bn';
    const html = buildPayVerifyReceiptHtml(session, lang);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${session.receiptNumber || session.orderId}.html"`);
    res.send(html);
  });

  // PayVerify Webhook (server-side HMAC-SHA256 verified, idempotent, strict amount match)
  app.post('/api/payverify/webhook', (req: express.Request & { rawBody?: string }, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const rawBody = req.rawBody || JSON.stringify(req.body || {});
    const signatureHeader =
      (req.headers['x-payverify-signature'] as string | undefined) ||
      (req.headers['x-signature'] as string | undefined) ||
      (req.headers['x-hub-signature-256'] as string | undefined);
    const result = processPayVerifyWebhook(payverifyState, {
      rawBody,
      signatureHeader,
      parsedBody: (req.body || {}) as Record<string, unknown>,
    });
    res.status(result.statusCode).json(result.body);
  });

  // =========================================================================
  // Xona (জোনা) In-App Assistant Guide API (Server-side secrets only)
  // =========================================================================
  const xonaState = getDefaultXonaState();

  // Public non-secret Xona config (ON/OFF, name জোনা, voice profile — NEVER keys!)
  app.get('/api/xona/public-config', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, config: buildXonaPublicConfig(xonaState) });
  });

  // Accurate non-secret Xona health endpoint (reports Worker status, fallback models & offline guide readiness)
  // Supports ?warm=1 for lightweight throttled background Worker keep-warm ping
  let lastWorkerWarmAt = 0;
  let xonaWorkerChatBackoffUntil = 0;
  const extractGeminiInteractionText = (interaction: unknown): string => {
    const obj = interaction as {
      output_text?: unknown;
      outputs?: Array<{ type?: string; text?: string }>;
      steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    } | null;
    if (!obj) return '';
    if (Array.isArray(obj.steps)) {
      const parts: string[] = [];
      for (const step of obj.steps) {
        if (step?.type === 'model_output' && Array.isArray(step.content)) {
          for (const item of step.content) {
            if (item?.type === 'text' && typeof item.text === 'string' && item.text.trim()) {
              parts.push(item.text.trim());
            }
          }
        }
      }
      if (parts.length > 0) return parts.join('\n').trim();
    }
    if (typeof obj.output_text === 'string' && obj.output_text.trim()) {
      return obj.output_text.trim();
    }
    if (Array.isArray(obj.outputs)) {
      const parts = obj.outputs
        .filter((o) => typeof o?.text === 'string' && o.text.trim())
        .map((o) => String(o.text).trim());
      if (parts.length > 0) return parts.join('\n').trim();
    }
    return '';
  };
  app.get('/api/xona/health', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const health = buildXonaHealthResponse(xonaState);
    const shouldWarm = String(req.query.warm || '') === '1';
    if (shouldWarm && Date.now() - lastWorkerWarmAt > 45_000 && xonaState.config.apiBaseUrl) {
      lastWorkerWarmAt = Date.now();
      const warmUrl = `${xonaState.config.apiBaseUrl.replace(/\/+$/, '')}/health`;
      if (isSafeHttpsGatewayUrl(warmUrl)) {
        void fetch(warmUrl, { signal: AbortSignal.timeout(4000) }).catch(() => {});
      }
    }
    res.json({ ...health, warmed: shouldWarm });
  });

  // Grounded chat endpoint (uses app help content ONLY; never invents salary/law numbers)
  app.post('/api/xona/chat', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const explicitlyDisabledEnv =
      String(process.env.XONA_ENABLED || '').trim().toLowerCase() === 'false';
    if (explicitlyDisabledEnv && !xonaState.config.enabled) {
      res.status(403).json({
        ok: false,
        error: 'XONA_DISABLED',
        messageBn: 'জোনা সহায়ক বর্তমানে বন্ধ আছে।',
      });
      return;
    }
    const body = req.body || {};
    const question =
      typeof body.question === 'string'
        ? body.question.trim()
        : typeof body.message === 'string'
        ? body.message.trim()
        : '';
    if (question.length > 600) {
      res.status(400).json({
        ok: false,
        error: 'QUESTION_TOO_LONG',
        messageBn: 'প্রশ্নটি ৬০০ অক্ষরের মধ্যে লিখুন।',
      });
      return;
    }
    const lang = body.lang === 'en' ? 'en' : 'bn';
    const activeTab = typeof body.activeTab === 'string' ? body.activeTab.slice(0, 40) : 'dashboard';
    const moreSubView = typeof body.moreSubView === 'string' ? body.moreSubView.slice(0, 40) : '';
    const inputType = body.inputType === 'voice' ? 'voice' : 'chat';
    const eventId = typeof body.eventId === 'string' ? body.eventId.slice(0, 80) : undefined;
    const skipLocalGuide = Boolean(body.skipLocalGuide);
    const wantsStream = Boolean(body.stream);
    const history: XonaConversationTurn[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (t: unknown): t is XonaConversationTurn =>
              Boolean(t) &&
              typeof t === 'object' &&
              ((t as { role?: unknown }).role === 'user' ||
                (t as { role?: unknown }).role === 'assistant') &&
              typeof (t as { text?: unknown }).text === 'string' &&
              String((t as { text: string }).text).trim().length > 0
          )
          .slice(-XONA_MAX_HISTORY_TURNS)
          .map((t: XonaConversationTurn) => ({
            role: t.role,
            text: t.text.trim().slice(0, 500),
          }))
      : [];
    const userSummary =
      typeof body.userSummary === 'string' ? body.userSummary.trim().slice(0, 720) : '';
    const subTabs =
      body.subTabs && typeof body.subTabs === 'object'
        ? (body.subTabs as XonaActiveSubTabs)
        : undefined;
    const panelContext =
      body.panelContext && typeof body.panelContext === 'object'
        ? (body.panelContext as XonaPanelContext)
        : undefined;
    const detailed = isXonaDetailedRequest(question);
    const maxTokens =
      typeof body.maxTokens === 'number' && Number.isFinite(body.maxTokens)
        ? Math.max(80, Math.min(800, Math.round(body.maxTokens)))
        : detailed
        ? XONA_WORKER_DETAILED_MAX_TOKENS
        : XONA_WORKER_MAX_TOKENS;
    const memoryDigest =
      typeof body.memoryDigest === 'string' ? body.memoryDigest.trim().slice(0, 360) : '';
    const olderSummary =
      typeof body.olderSummary === 'string' ? body.olderSummary.trim().slice(0, 320) : '';
    const systemPrompt =
      typeof body.systemPrompt === 'string' && body.systemPrompt.trim()
        ? body.systemPrompt.trim().slice(0, 3400)
        : buildXonaWorkerSystemPrompt({
            lang,
            activeTab,
            moreSubView,
            subTabs,
            panelContext,
            userSummary,
            detailed,
            adminNote: xonaState.config.knowledgeNote,
            memoryDigest,
            olderSummary,
          }).slice(0, 3400);
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization).catch(() => null);

    const sendFastReply = (text: string, usedModel: string, source: string, retriedCount = 0) => {
      if (wantsStream) {
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        const words = text.split(/(\s+)/);
        const chunkSize = 6;
        for (let i = 0; i < words.length; i += chunkSize) {
          const delta = words.slice(i, i + chunkSize).join('');
          res.write(`data: ${JSON.stringify({ delta, model: usedModel })}\n\n`);
        }
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }
      res.json({
        ok: true,
        reply: text,
        matchedTabId: null,
        isUnknown: false,
        source,
        usedModel,
        retriedCount,
        retryableError: false,
      });
    };

    // Prompt 114 SECURITY: Reject any request for another user's data/ID/admin records BEFORE calling Worker or Gemini
    if (isOtherUserDataRequest(question)) {
      sendFastReply(
        lang === 'en' ? XONA_OWN_DATA_ONLY_REPLY_EN : XONA_OWN_DATA_ONLY_REPLY_BN,
        'security-guard',
        'in_app_guide',
        0
      );
      return;
    }

    // Fast Worker-first with 1.5s hedged Gemini fallback so slow Worker never triggers busy fallback
    const skipWorkerNow = Date.now() < xonaWorkerChatBackoffUntil;
    const callFastGemini = async (): Promise<{ text: string; model: string } | null> => {
      const ai = getGenAIClient();
      if (!ai) return null;
      const formattedHistory = history
        .map((t) => `${t.role === 'user' ? 'User' : 'Xona'}: ${t.text}`)
        .join('\n');
      const promptInput = formattedHistory
        ? `Recent conversation:\n${formattedHistory}\n\nUser now says: ${question}`
        : question;
      const chatModels = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;
      for (const chatModel of chatModels) {
        try {
          const interaction = await Promise.race([
            ai.interactions.create({
              model: chatModel,
              system_instruction: systemPrompt,
              input: promptInput,
              generation_config: {
                max_output_tokens: maxTokens,
                thinking_level: 'minimal',
              } as Record<string, unknown>,
              store: false,
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('GEMINI_FAST_TIMEOUT')), 6500)
            ),
          ]);
          let aiText = extractGeminiInteractionText(interaction);
          if (aiText && isEnglishReplyToBanglaInput(aiText, lang)) {
            continue;
          }
          if (aiText) {
            aiText = coerceShortXonaReply(aiText, detailed);
            return { text: aiText, model: chatModel };
          }
        } catch {
          // Try fallback model only on quota/error
        }
      }
      return null;
    };

    if (skipWorkerNow) {
      const gRes = await callFastGemini();
      if (gRes) {
        sendFastReply(gRes.text, gRes.model, 'external_xona', 0);
        return;
      }
      if (lang === 'bn') {
        const safeBn = buildXonaBanglaFallback(question, activeTab, moreSubView, subTabs, panelContext);
        sendFastReply(safeBn, 'local-fallback', 'external_xona', 0);
        return;
      }
    }

    const workerPromise = generateXonaReply(xonaState, {
      question,
      activeTab,
      moreSubView,
      subTabs,
      panelContext,
      lang,
      inputType,
      eventId,
      skipLocalGuide,
      maxRetries: XONA_FAST_MAX_RETRIES,
      timeoutMs: XONA_WORKER_FAST_TIMEOUT_MS,
      history,
      userSummary,
      systemPrompt,
      userId: authUser?.uid || null,
      userEmail: authUser?.email || null,
    });

    const raceWinner = await new Promise<
      | { kind: 'worker'; result: Awaited<ReturnType<typeof generateXonaReply>> }
      | { kind: 'gemini'; text: string; model: string }
    >((resolve) => {
      let settled = false;
      let geminiStarted = false;
      let workerDone = false;
      let workerRes: Awaited<ReturnType<typeof generateXonaReply>> | null = null;
      let hedgeTimer: ReturnType<typeof setTimeout> | null = null;

      const startGemini = () => {
        if (geminiStarted || settled) return;
        geminiStarted = true;
        void callFastGemini().then((gRes) => {
          if (settled) return;
          if (gRes) {
            settled = true;
            if (hedgeTimer) clearTimeout(hedgeTimer);
            resolve({ kind: 'gemini', text: gRes.text, model: gRes.model });
          } else if (workerDone && workerRes) {
            settled = true;
            resolve({ kind: 'worker', result: workerRes });
          }
        });
      };

      hedgeTimer = setTimeout(startGemini, 1800);

      void workerPromise
        .then((res) => {
          workerDone = true;
          workerRes = res;
          if (settled) return;
          if (res.source !== 'worker_error' && res.ok && res.reply) {
            xonaWorkerChatBackoffUntil = 0;
            settled = true;
            if (hedgeTimer) clearTimeout(hedgeTimer);
            resolve({ kind: 'worker', result: res });
          } else {
            xonaWorkerChatBackoffUntil = Date.now() + 45_000;
            if (hedgeTimer) clearTimeout(hedgeTimer);
            if (!geminiStarted) {
              startGemini();
            }
          }
        })
        .catch(() => {
          workerDone = true;
          xonaWorkerChatBackoffUntil = Date.now() + 45_000;
          if (hedgeTimer) clearTimeout(hedgeTimer);
          if (!geminiStarted) startGemini();
        });
    });

    if (raceWinner.kind === 'gemini') {
      sendFastReply(raceWinner.text, raceWinner.model, 'external_xona', 0);
      return;
    }

    const result = raceWinner.result;
    if (result.source === 'worker_error' && lang === 'bn') {
      const safeBn = buildXonaBanglaFallback(question, activeTab, moreSubView, subTabs, panelContext);
      sendFastReply(safeBn, 'local-fallback', 'external_xona', result.retriedCount || 0);
      return;
    }

    if (result.ok && result.source === 'external_xona' && wantsStream && result.reply) {
      sendFastReply(result.reply, result.usedModel || 'worker', result.source, result.retriedCount || 0);
      return;
    }

    res.json(result);
  });

  // Server & Worker TTS proxy route (Worker POST /xona/tts -> Gemini Flash TTS v1beta fallback)
  app.post('/api/xona/tts', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const explicitlyDisabledEnv =
      String(process.env.XONA_ENABLED || '').trim().toLowerCase() === 'false';
    if (explicitlyDisabledEnv && !xonaState.config.enabled) {
      res.status(403).json({ ok: false, error: 'XONA_DISABLED' });
      return;
    }
    const body = req.body || {};
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ ok: false, error: 'TEXT_REQUIRED' });
      return;
    }
    if (text.length > 900) {
      res.status(400).json({ ok: false, error: 'TEXT_TOO_LONG' });
      return;
    }
    const lang: 'bn' | 'en' = body.lang === 'en' ? 'en' : 'bn';
    const rawWorkerUrl = typeof body.workerUrl === 'string' ? body.workerUrl.trim() : '';
    const workerUrl =
      rawWorkerUrl && isSafeHttpsGatewayUrl(rawWorkerUrl) ? rawWorkerUrl : undefined;

    const ttsRes = await synthesizeXonaSpeech(xonaState, {
      text,
      lang,
      workerUrl,
      contentAi: ttsContentAi as unknown as XonaContentTtsClient | null,
      audioAi: audioAi as unknown as XonaAudioAiClient | null,
    });

    if (!ttsRes.ok) {
      res.status(ttsRes.status).json({
        ok: false,
        error: ttsRes.error,
        ...(ttsRes.reason ? { reason: ttsRes.reason } : {}),
      });
      return;
    }

    res.setHeader('Content-Type', ttsRes.mimeType || 'audio/wav');
    res.setHeader('Cache-Control', 'private, max-age=1800');
    res.setHeader('X-Xona-Tts-Source', ttsRes.source);
    res.send(ttsRes.audioBuffer);
  });

  // Privacy-safe usage event logger (aggregate metadata only — zero amounts/transcripts)
  app.post('/api/xona/event', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!xonaState.config.enabled) {
      res.status(200).json({ ok: true, ignored: true });
      return;
    }
    const body = req.body || {};
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization).catch(() => null);
    const saved = recordXonaUsageEvent(xonaState, {
      id: typeof body.id === 'string' ? body.id.slice(0, 80) : undefined,
      userId: authUser?.uid || null,
      userEmail: authUser?.email || null,
      inputType: body.inputType,
      actionCategory: body.actionCategory,
      activeTab: typeof body.activeTab === 'string' ? body.activeTab.slice(0, 40) : 'dashboard',
      result: body.result,
    });
    if (!saved) {
      res.status(400).json({ ok: false, error: 'INVALID_EVENT' });
      return;
    }
    res.json({ ok: true, id: saved.id });
  });

  // Admin: Aggregate & masked Xona usage analytics (verified Admin / Super Admin only)
  app.get('/api/admin/xona/analytics', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || (!authUser.isAdmin && !authUser.isSuperAdmin)) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত অ্যাডমিন জোনা ব্যবহারের তথ্য দেখতে পারবেন।',
        messageEn: 'Permission denied: only verified admins can view Xona usage analytics.',
      });
      return;
    }
    res.json(buildXonaAnalyticsResponse(xonaState, req.query.filter));
  });

  // Admin: Read masked Xona settings & audit logs (Super Admin only)
  app.get('/api/admin/xona/config', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন জোনা কী দেখতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can view Xona keys.',
      });
      return;
    }
    res.json({
      ok: true,
      status: buildXonaAdminStatus(xonaState),
      auditLogs: xonaState.auditLogs.slice(0, 20),
    });
  });

  // Admin: Save Xona ON/OFF, voice profile, and masked connection key
  app.put('/api/admin/xona/config', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন জোনা সেটিংস সংরক্ষণ করতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can save Xona settings.',
      });
      return;
    }
    const result = updateXonaAdminConfig(xonaState, authUser.uid, req.body || {});
    if (!result.ok) {
      res.status(400).json({ ok: false, error: 'INVALID_CONFIG', messageBn: result.errorBn, messageEn: result.errorEn });
      return;
    }
    res.json({
      ok: true,
      status: result.status,
      auditLogs: xonaState.auditLogs.slice(0, 20),
    });
  });

  // Admin: Real connection test against optional external Xona endpoint
  app.post('/api/admin/xona/test', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন জোনা সংযোগ পরীক্ষা করতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can test Xona connection.',
      });
      return;
    }
    const status = await testXonaConnection(xonaState, authUser.uid);
    res.json({
      ok: status.lastTestStatus === 'ok',
      status,
      auditLogs: xonaState.auditLogs.slice(0, 20),
    });
  });

  // =========================================================================
  // UNIFIED INTEGRATIONS HUB (PayVerify, Xona, XADIK AI, SendX BD)
  // =========================================================================
  const hubState = getDefaultIntegrationsHubState();

  // Public non-secret flags only (no keys, no URLs)
  app.get('/api/integrations/public-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      integrations: buildPublicIntegrationsStatus({
        payverify: payverifyState,
        xona: xonaState,
        hub: hubState,
      }),
    });
  });

  // Admin: Unified hub overview with real usage stats & badges (Super Admin only)
  app.get('/api/admin/integrations/hub', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন ইন্টিগ্রেশন হাব পরিচালনা করতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can manage Integrations Hub.',
      });
      return;
    }
    res.json(
      buildIntegrationsHubOverview({
        payverify: payverifyState,
        xona: xonaState,
        hub: hubState,
      })
    );
  });

  // Admin: Instant ON/OFF toggle from Hub Home
  app.put('/api/admin/integrations/:id/toggle', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন চালু/বন্ধ করতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can toggle integrations.',
      });
      return;
    }
    const id = String(req.params.id || '');
    if (!isRealIntegrationId(id)) {
      res.status(400).json({ ok: false, error: 'INVALID_ID', messageBn: 'অবৈধ ইন্টিগ্রেশন।' });
      return;
    }
    const enabled = Boolean(req.body?.enabled);

    if (id === 'payverify') {
      const r = updateAdminConfig(payverifyState, authUser.uid, { enabled });
      if (!r.ok) {
        res.status(400).json({ ok: false, messageBn: r.errorBn });
        return;
      }
    } else if (id === 'xona') {
      const r = updateXonaAdminConfig(xonaState, authUser.uid, { enabled });
      if (!r.ok) {
        res.status(400).json({ ok: false, messageBn: r.errorBn });
        return;
      }
    } else if (isExtraIntegrationId(id)) {
      const r = updateExtraIntegrationAdminConfig(hubState, id, { enabled }, authUser.uid);
      if (!r.ok) {
        res.status(400).json({ ok: false, messageBn: r.errorBn });
        return;
      }
    }

    res.json(
      buildIntegrationsHubOverview({
        payverify: payverifyState,
        xona: xonaState,
        hub: hubState,
      })
    );
  });

  // Admin: Danger zone disconnect (clears secrets, sets OFF, logs audit)
  app.post('/api/admin/integrations/:id/disconnect', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন ডিসকানেক্ট করতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can disconnect integrations.',
      });
      return;
    }
    const id = String(req.params.id || '');
    if (!isRealIntegrationId(id)) {
      res.status(400).json({ ok: false, error: 'INVALID_ID', messageBn: 'অবৈধ ইন্টিগ্রেশন।' });
      return;
    }

    if (id === 'payverify') {
      disconnectPayVerifyState(payverifyState, authUser.uid);
    } else if (id === 'xona') {
      disconnectXonaState(xonaState, authUser.uid);
    } else if (isExtraIntegrationId(id)) {
      disconnectExtraIntegration(hubState, id, authUser.uid);
    }

    res.json(
      buildIntegrationsHubOverview({
        payverify: payverifyState,
        xona: xonaState,
        hub: hubState,
      })
    );
  });

  // Admin: XADIK AI / SendX BD config read
  app.get('/api/admin/integrations/extra/:id/config', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন এই ইন্টিগ্রেশন কী দেখতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can view integration keys.',
      });
      return;
    }
    const id = String(req.params.id || '');
    if (!isExtraIntegrationId(id)) {
      res.status(400).json({ ok: false, error: 'INVALID_ID', messageBn: 'অবৈধ ইন্টিগ্রেশন।' });
      return;
    }
    res.json({
      ok: true,
      status: buildExtraIntegrationAdminStatus(hubState, id),
    });
  });

  // Admin: XADIK AI / SendX BD config save
  app.put('/api/admin/integrations/extra/:id/config', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন সেটিংস সংরক্ষণ করতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can save integration settings.',
      });
      return;
    }
    const id = String(req.params.id || '');
    if (!isExtraIntegrationId(id)) {
      res.status(400).json({ ok: false, error: 'INVALID_ID', messageBn: 'অবৈধ ইন্টিগ্রেশন।' });
      return;
    }
    const result = updateExtraIntegrationAdminConfig(hubState, id, req.body || {}, authUser.uid);
    if (!result.ok) {
      res.status(400).json({
        ok: false,
        error: 'INVALID_CONFIG',
        messageBn: result.errorBn,
        messageEn: result.errorEn,
      });
      return;
    }
    res.json({ ok: true, status: result.status });
  });

  // Admin: XADIK AI / SendX BD real connection test
  app.post('/api/admin/integrations/extra/:id/test', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authUser = await verifyFirebaseBearerToken(req.headers.authorization);
    if (!authUser || !authUser.isSuperAdmin) {
      res.status(403).json({
        ok: false,
        error: 'PERMISSION_DENIED',
        messageBn: 'অনুমতি নেই: শুধুমাত্র যাচাইকৃত সুপার অ্যাডমিন সংযোগ পরীক্ষা করতে পারবেন।',
        messageEn: 'Permission denied: only verified Super Admins can test integration connections.',
      });
      return;
    }
    const id = String(req.params.id || '');
    if (!isExtraIntegrationId(id)) {
      res.status(400).json({ ok: false, error: 'INVALID_ID', messageBn: 'অবৈধ ইন্টিগ্রেশন।' });
      return;
    }
    const status = await testExtraIntegrationConnection(hubState, id, authUser.uid);
    res.json({ ok: status.lastTestStatus === 'ok', status });
  });

  // Server-side Gemini Vision endpoint: Parse Bangladesh garment worker payslip photo into structured fields
  app.post('/api/gemini/parse-payslip', async (req, res) => {
    try {
      const { imageBase64, mimeType } = req.body || {};
      if (!imageBase64 || typeof imageBase64 !== 'string') {
        res.status(400).json({ error: 'IMAGE_REQUIRED' });
        return;
      }

      const safeMime =
        typeof mimeType === 'string' && /^image\/(jpeg|jpg|png|webp)$/i.test(mimeType)
          ? mimeType
          : 'image/jpeg';

      // Strip optional data URI prefix
      const cleanBase64 = imageBase64.replace(/^data:image\/[a-zA-Z+]+;base64,/, '').trim();
      if (!cleanBase64 || cleanBase64.length < 100) {
        res.status(400).json({ error: 'INVALID_IMAGE' });
        return;
      }

      const ai = getGenAIClient();
      if (!ai) {
        res.status(200).json({
          ok: false,
          error: 'AI_UNAVAILABLE',
          messageBn: 'স্বয়ংক্রিয় ছবি পড়া এখন উপলব্ধ নয়। নিচে পে-স্লিপের সংখ্যাগুলো হাতে লিখে যাচাই করুন।',
          messageEn: 'Automatic photo reading is currently unavailable. Please enter the payslip numbers manually below.',
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: safeMime,
                  data: cleanBase64,
                },
              },
              {
                text: 'Extract all visible salary payslip numbers from this Bangladesh garment factory payslip image. Convert Bengali numerals to standard numbers. If this image is NOT a payslip or is too blurry to read any numbers, set isPayslip=false. For any field not clearly visible, return null — NEVER guess or invent values.',
              },
            ],
          },
        ],
        config: {
          systemInstruction:
            'You are an accurate OCR extractor for Bangladesh garment factory salary payslips (in Bengali or English). Never guess missing numbers; return null for unreadable or absent fields.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isPayslip: { type: Type.BOOLEAN },
              grossSalary: { type: Type.NUMBER, nullable: true },
              basicSalary: { type: Type.NUMBER, nullable: true },
              houseRentAllowance: { type: Type.NUMBER, nullable: true },
              medicalAllowance: { type: Type.NUMBER, nullable: true },
              transportAllowance: { type: Type.NUMBER, nullable: true },
              foodAllowance: { type: Type.NUMBER, nullable: true },
              presentDays: { type: Type.NUMBER, nullable: true },
              absentDays: { type: Type.NUMBER, nullable: true },
              otHours: { type: Type.NUMBER, nullable: true },
              otAmount: { type: Type.NUMBER, nullable: true },
              attendanceBonus: { type: Type.NUMBER, nullable: true },
              otherAllowances: { type: Type.NUMBER, nullable: true },
              advanceDeduction: { type: Type.NUMBER, nullable: true },
              absentDeduction: { type: Type.NUMBER, nullable: true },
              otherDeductions: { type: Type.NUMBER, nullable: true },
              netPayable: { type: Type.NUMBER, nullable: true },
            },
            required: ['isPayslip'],
          },
        },
      });

      const text = response.text?.trim();
      if (!text) {
        res.status(200).json({
          ok: false,
          error: 'UNREADABLE',
          messageBn: 'ছবি থেকে সংখ্যা পড়া যায়নি। পরিষ্কার ছবি তুলুন অথবা হাতে সংখ্যা লিখুন।',
          messageEn: 'Could not read numbers from the image. Try a clearer photo or enter manually.',
        });
        return;
      }

      const parsedRaw = JSON.parse(text);
      if (!parsedRaw.isPayslip) {
        res.status(200).json({
          ok: false,
          error: 'NOT_A_PAYSLIP',
          messageBn: 'ছবিটি পে-স্লিপ মনে হচ্ছে না বা ঝাপসা। পরিষ্কার পে-স্লিপের ছবি দিন অথবা হাতে লিখুন।',
          messageEn: 'This image does not look like a readable payslip. Upload a clearer photo or enter numbers manually.',
        });
        return;
      }

      const toNumOrNull = (val: unknown): number | null => {
        if (val === null || val === undefined || val === '') return null;
        const n = Number(val);
        return Number.isFinite(n) && n >= 0 ? n : null;
      };

      res.json({
        ok: true,
        parsed: {
          grossSalary: toNumOrNull(parsedRaw.grossSalary),
          basicSalary: toNumOrNull(parsedRaw.basicSalary),
          houseRentAllowance: toNumOrNull(parsedRaw.houseRentAllowance),
          medicalAllowance: toNumOrNull(parsedRaw.medicalAllowance),
          transportAllowance: toNumOrNull(parsedRaw.transportAllowance),
          foodAllowance: toNumOrNull(parsedRaw.foodAllowance),
          presentDays: toNumOrNull(parsedRaw.presentDays),
          absentDays: toNumOrNull(parsedRaw.absentDays),
          otHours: toNumOrNull(parsedRaw.otHours),
          otAmount: toNumOrNull(parsedRaw.otAmount),
          attendanceBonus: toNumOrNull(parsedRaw.attendanceBonus),
          otherAllowances: toNumOrNull(parsedRaw.otherAllowances),
          advanceDeduction: toNumOrNull(parsedRaw.advanceDeduction),
          absentDeduction: toNumOrNull(parsedRaw.absentDeduction),
          otherDeductions: toNumOrNull(parsedRaw.otherDeductions),
          netPayable: toNumOrNull(parsedRaw.netPayable),
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(200).json({
        ok: false,
        error: 'OCR_ERROR',
        messageBn: 'ছবি বিশ্লেষণে সমস্যা হয়েছে। নিচে হাতে সংখ্যা লিখে যাচাই করতে পারেন।',
        messageEn: 'Failed to analyze image. You can enter the numbers manually below.',
        detail: message,
      });
    }
  });

  // Server-side Gemini endpoint: Parse Bengali/English voice transcript into structured entry proposal
  app.post('/api/gemini/parse-voice', async (req, res) => {
    try {
      const { transcript, currentDate } = req.body || {};
      if (!transcript || typeof transcript !== 'string') {
        res.status(400).json({ error: 'Transcript is required' });
        return;
      }

      const ai = getGenAIClient();
      if (!ai) {
        res.status(200).json({
          fallback: true,
          error: 'AI_UNAVAILABLE',
          message: 'Server AI key not configured; using local deterministic parser.',
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Parse this Bangladesh garment worker's voice note into a structured entry proposal. Today's date is ${currentDate || '2026-10-26'}. Voice note: "${transcript}"`,
        config: {
          systemInstruction:
            'You are a precise data parser for Shromik Sathi, an app for garment workers in Bangladesh. Classify the spoken Bengali or English input into one of: "overtime", "expense", "payment", "attendance", or "reminder". Extract numerical amounts, hours, categories, and a clean Bengali summary.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              entryType: {
                type: Type.STRING,
                description: 'One of: overtime, expense, payment, attendance, reminder',
              },
              date: {
                type: Type.STRING,
                description: 'YYYY-MM-DD format',
              },
              amountOrHours: {
                type: Type.NUMBER,
                description: 'Hours for overtime, or BDT amount for expense/payment',
              },
              categoryOrStatus: {
                type: Type.STRING,
                description: 'Category for expense/reminder, paymentMethod for payment, or status for attendance',
              },
              notes: {
                type: Type.STRING,
                description: 'Clean summary note in Bengali',
              },
            },
            required: ['entryType', 'date', 'amountOrHours', 'categoryOrStatus', 'notes'],
          },
        },
      });

      const text = response.text;
      if (!text) {
        res.status(200).json({ fallback: true, error: 'Empty AI response' });
        return;
      }
      res.json(JSON.parse(text.trim()));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(200).json({ fallback: true, error: 'GEMINI_FALLBACK', message });
    }
  });

  // Server-side Gemini endpoint: Complex Salary & Overtime Audit / Labor Law Query
  app.post('/api/gemini/analyze-records', async (req, res) => {
    try {
      const { query, contextSummary } = req.body || {};
      if (!query || typeof query !== 'string') {
        res.status(400).json({ error: 'Query is required' });
        return;
      }

      const ai = getGenAIClient();
      if (!ai) {
        res.status(200).json({
          fallback: true,
          error: 'AI_UNAVAILABLE',
          message: 'AI key not configured.',
        });
        return;
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Worker Context: ${JSON.stringify(contextSummary || {})}\n\nWorker Question: ${query}`,
        config: {
          systemInstruction:
            'You are a knowledgeable Bangladesh Labor Act (বাংলাদেশ শ্রম আইন ২০০৬) and garment worker financial calculation advisor. Always respond in clear, respectful Bengali (unless asked in English). Explain overtime formulas ((Basic / 208) * 2), leave entitlements, and salary breakdowns clearly, and remind the worker that calculated values are personal estimates and not official factory payroll slips.',
        },
      });

      res.json({ answer: response.text || '' });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      res.status(200).json({ fallback: true, error: 'GEMINI_FALLBACK', message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const relPath = '/' + path.relative(distPath, filePath).replace(/\\/g, '/');
          const policy = resolveStaticCachePolicy(relPath);
          if (policy === 'no-cache') {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (policy === 'immutable') {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Shromik Sathi server running on http://0.0.0.0:${PORT}`);
    // Pre-warm core Bangla soft-female voice clips into server RAM cache (non-blocking)
    if (ttsContentAi || audioAi) {
      const warmPhrases = [
        'একটু অপেক্ষা করুন, দেখে নিচ্ছি।',
        'আসসালামু আলাইকুম! আমি জোনা — কেমন আছেন? বলুন, কীভাবে সাহায্য করতে পারি?',
        'কার্ডটি নিচে দেখিয়েছি — ঠিক থাকলে হ্যাঁ বলুন বা চাপুন, না হলে না বলুন।',
      ];
      void (async () => {
        for (const phrase of warmPhrases) {
          try {
            await synthesizeXonaSpeech(xonaState, {
              text: phrase,
              lang: 'bn',
              contentAi: ttsContentAi as unknown as XonaContentTtsClient | null,
              audioAi: audioAi as unknown as XonaAudioAiClient | null,
            });
          } catch {
            // Non-blocking warmup failure; live requests retry normally
          }
        }
      })();
    }
  });
}

startServer();
