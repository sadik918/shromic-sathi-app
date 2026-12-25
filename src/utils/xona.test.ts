import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DEFAULT_VOICE,
  XONA_TAB_GUIDES,
  XONA_UNKNOWN_REPLY_BN,
  XONA_VOICE_OPTIONS,
  XONA_FALLBACK_MODEL,
  XONA_PRIMARY_MODEL,
  XONA_RETRYING_BN,
  XONA_WORKER_DOWN_REPLY_BN,
  XONA_POLITE_UNKNOWN_BN,
  answerXonaFromInAppGuide,
  buildXonaCancelReply,
  buildXonaGreeting,
  buildXonaNaturalConversationReply,
  buildXonaPoliteUnknownReply,
  buildXonaSavedReply,
  buildXonaTabContext,
  buildXonaWorkerSystemPrompt,
  clampXonaVoiceRate,
  clearXonaQueue,
  detectXonaReplyLanguage,
  dismissXonaBnVoiceNote,
  enqueueXonaMessage,
  evaluateCallModeSilenceStep,
  fetchWithXonaRetry,
  formatXonaGuideReply,
  getXonaHiddenStorageKey,
  hasBengaliScript,
  isBanglaVoiceAvailable,
  isXonaBnVoiceNoteDismissed,
  isXonaGuideQuestion,
  isXonaNavStubReply,
  isXonaSmallTalkOrGreeting,
  isXonaUnintelligibleInput,
  listAvailableXonaVoices,
  normalizeBanglishForIntent,
  normalizeTextForXonaTts,
  pickXonaFemaleVoice,
  readXonaAdminDeviceVoice,
  readXonaHiddenPreference,
  readXonaQueue,
  readXonaVoicePrefs,
  removeXonaQueuedMessage,
  resolveActiveXonaGuide,
  resolveGuideNavTarget,
  sanitizeXonaErrorForUser,
  splitReadySentences,
  writeXonaAdminDeviceVoice,
  writeXonaHiddenPreference,
  writeXonaVoicePrefs,
  type XonaConversationTurn,
} from './xonaGuide.ts';
import {
  buildXonaAdminStatus,
  buildXonaHealthResponse,
  buildXonaPublicConfig,
  createXonaRuntimeState,
  generateXonaReply,
  testXonaConnection,
  updateXonaAdminConfig,
} from './xonaServer.ts';
import { buildXonaUserDataSummary, parseXonaIntent } from './xonaActions.ts';

test('Xona assistant name is জোনা and TTS normalizes pronunciation away from সোনা/Xona', () => {
  assert.equal(XONA_ASSISTANT_NAME_BN, 'জোনা');
  assert.equal(XONA_DEFAULT_VOICE, 'soft_female_bn');

  const spoken = normalizeTextForXonaTts('হ্যালো! আমি Xona বা xona, সোনা নই।');
  assert.ok(!spoken.includes('Xona'));
  assert.ok(!spoken.includes('xona'));
  assert.ok(!spoken.includes('সোনা'));
  assert.ok(spoken.includes('জোনা'));
});

test('Every required app tab and More sub-view resolves to its own grounded Bangla guide', () => {
  const cases: Array<[string, string | undefined, string]> = [
    ['dashboard', undefined, 'dashboard'],
    ['attendance', undefined, 'attendance'],
    ['overtime', undefined, 'overtime'],
    ['salary', undefined, 'salary'],
    ['expenses', undefined, 'expenses'],
    ['more', 'menu', 'more'],
    ['more', 'personal_loans', 'personal_loans'],
    ['more', 'calculator', 'calculator'],
    ['more', 'documents', 'documents'],
    ['more', 'reports', 'reports'],
    ['more', 'subscriptions', 'subscriptions'],
    ['more', 'contacts', 'contacts'],
    ['more', 'factory', 'factory'],
    ['more', 'alarm', 'alarm'],
    ['more', 'reminders', 'alarm'],
    ['more', 'support', 'support'],
    ['more', 'profile', 'profile'],
  ];

  for (const [tab, sub, expectedId] of cases) {
    const guide = resolveActiveXonaGuide(tab, sub);
    assert.equal(guide.id, expectedId, `Expected ${tab}/${sub} -> ${expectedId}`);
    assert.ok(guide.whatIsBn.length > 10);
    assert.ok(guide.stepsBn.length >= 2);
    assert.ok(guide.exampleBn.includes('উদাহরণ'));
    assert.ok(guide.quickChipsBn[0].includes('এই tab-এ কী করবো'));
  }

  assert.ok(XONA_TAB_GUIDES.length >= 15);
});

test('Context-aware quick question returns current tab guide and unknown questions return honest helpline reply', () => {
  const salaryAns = answerXonaFromInAppGuide({
    question: 'এই tab-এ কী করবো?',
    activeTab: 'salary',
    lang: 'bn',
  });
  assert.equal(salaryAns.isUnknown, false);
  assert.equal(salaryAns.matchedTabId, 'salary');
  assert.ok(salaryAns.reply.includes('বেতন'));
  assert.ok(salaryAns.reply.includes('ধাপে ধাপে'));

  const trxAns = answerXonaFromInAppGuide({
    question: 'TrxID দিলেই কি প্ল্যান চালু হবে?',
    activeTab: 'more',
    moreSubView: 'subscriptions',
    lang: 'bn',
  });
  assert.equal(trxAns.isUnknown, false);
  assert.ok(trxAns.reply.includes('যাচাই চলছে'));

  const unknownAns = answerXonaFromInAppGuide({
    question: 'আজকে ঢাকার আবহাওয়া ও আগামীকালের ন্যূনতম মজুরি কত হবে?',
    activeTab: 'dashboard',
    lang: 'bn',
  });
  assert.equal(unknownAns.isUnknown, true);
  assert.equal(unknownAns.reply, XONA_UNKNOWN_REPLY_BN);
  assert.ok(unknownAns.reply.includes('১৬৩৫৭'));
  assert.ok(unknownAns.reply.includes('৯৯৯'));
});

test('Admin Xona config uses Cloudflare Worker URL with zero API key required, masks optional legacy key, and hides button when OFF', async () => {
  const state = createXonaRuntimeState();
  assert.equal(state.config.apiBaseUrl, 'https://shromik-sathi.sadikulislam45974.workers.dev');

  const saved = updateXonaAdminConfig(state, 'admin_uid', {
    enabled: false,
    voiceProfile: 'soft_female_bn',
    apiBaseUrl: 'https://shromik-sathi.sadikulislam45974.workers.dev',
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;

  const adminStatus = buildXonaAdminStatus(state);
  assert.equal(adminStatus.hasConnectionKey, true);
  assert.equal(adminStatus.apiBaseUrl, 'https://shromik-sathi.sadikulislam45974.workers.dev');

  const pub = buildXonaPublicConfig(state);
  assert.equal(pub.enabled, false);
  assert.equal(pub.assistantNameBn, 'জোনা');
  assert.equal(pub.workerUrl, 'https://shromik-sathi.sadikulislam45974.workers.dev');

  // Invalid / non-HTTPS Worker URL fails honestly
  state.config.apiBaseUrl = 'http://insecure.local';
  const badTest = await testXonaConnection(state, 'admin_uid');
  assert.equal(badTest.lastTestStatus, 'failed');

  // Grounded reply works cleanly even without external Worker call
  state.config.apiBaseUrl = 'https://shromik-sathi.sadikulislam45974.workers.dev';
  const chatRes = await generateXonaReply(state, {
    question: 'এই tab-এ কী করবো?',
    activeTab: 'more',
    moreSubView: 'documents',
    lang: 'bn',
  });
  assert.equal(chatRes.ok, true);
  assert.equal(chatRes.source, 'in_app_guide');
  assert.ok(chatRes.reply.includes('ডকুমেন্ট ভল্ট'));
});

test('Worker /health test, /xona/chat {message}->{reply}, honest 502 retry fallback, and daily limit work as expected', async () => {
  const originalFetch = globalThis.fetch;
  try {
    // 1. Mock /health ok:true
    globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
      const urlStr = String(url);
      if (urlStr.endsWith('/health')) {
        assert.equal(init?.headers && (init.headers as Record<string, string>)['Authorization'], undefined);
        return new Response(JSON.stringify({ ok: true, service: 'shromik-sathi', gemini: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      if (urlStr.endsWith('/xona/chat')) {
        const parsed = JSON.parse(String(init?.body || '{}'));
        assert.equal(typeof parsed.message, 'string');
        return new Response(JSON.stringify({ reply: 'হাজিরা ট্যাবে তারিখ বেছে উপস্থিত দিন।' }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    const state = createXonaRuntimeState();
    const health = await testXonaConnection(state, 'admin_uid');
    assert.equal(health.lastTestStatus, 'ok');
    assert.ok(health.lastTestMessageBn.includes('HTTP 200'));

    const workerReply = await generateXonaReply(state, {
      question: 'হাজিরা tab-এ কীভাবে কাজ করবো?',
      activeTab: 'attendance',
      lang: 'bn',
      userId: 'worker_1',
      skipLocalGuide: true,
    });
    assert.equal(workerReply.source, 'external_xona');
    assert.equal(workerReply.reply, 'হাজিরা ট্যাবে তারিখ বেছে উপস্থিত দিন।');

    // 2. Daily limit hit returns friendly Bangla message
    const todayKey = Object.keys(state.dailyWorkerCounts)[0];
    state.dailyWorkerCounts[todayKey] = 25;
    const limited = await generateXonaReply(state, {
      question: 'একটি সম্পূর্ণ নতুন প্রশ্ন',
      activeTab: 'dashboard',
      lang: 'bn',
      userId: 'worker_1',
      skipLocalGuide: true,
    });
    assert.equal(limited.source, 'daily_limit');
    assert.ok(limited.reply.includes('সীমা'));

    // 3. Worker 502 error returns honest retry message without throwing
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ error: 'Gemini error' }), {
        status: 502,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;
    const down = await generateXonaReply(state, {
      question: 'আরেকটি প্রশ্ন',
      activeTab: 'dashboard',
      lang: 'bn',
      userId: 'worker_2',
      skipLocalGuide: true,
    });
    assert.equal(down.source, 'worker_error');
    assert.ok(down.reply.includes('আবার চেষ্টা করুন'));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Soft female voice picker prefers matching Bengali female voices', () => {
  const fakeVoices = [
    { name: 'Google US English Male', lang: 'en-US', voiceURI: 'en-male' },
    { name: 'Bangla Female Natural', lang: 'bn-BD', voiceURI: 'bn-female' },
    { name: 'Bangla Male', lang: 'bn-BD', voiceURI: 'bn-male' },
  ] as unknown as SpeechSynthesisVoice[];

  const picked = pickXonaFemaleVoice(fakeVoices, 'soft_female_bn');
  assert.equal(picked?.name, 'Bangla Female Natural');
});

test('Prompt 56: guide answers return grounded Bangla step-by-step text, match question language, reject nav stubs, and map optional open buttons', () => {
  const cases: Array<[string, string, string]> = [
    ['হাজিরা tab-এ কীভাবে কাজ করবো?', 'attendance', 'হাজিরা'],
    ['বেতন tab-এ কীভাবে কাজ করবো?', 'salary', 'বেতন'],
    ['হিসাব tab-এ কীভাবে কাজ করবো?', 'expenses', 'হিসাব'],
  ];

  for (const [question, expectedTabId, expectedLabel] of cases) {
    assert.equal(isXonaGuideQuestion(question), true);
    assert.equal(detectXonaReplyLanguage(question, 'en'), 'bn');

    const ans = answerXonaFromInAppGuide({
      question,
      activeTab: 'dashboard',
      lang: 'bn',
    });
    assert.equal(ans.isUnknown, false);
    assert.equal(ans.matchedTabId, expectedTabId);
    assert.ok(ans.reply.includes(expectedLabel));
    assert.ok(ans.reply.includes('ধাপে ধাপে'));
    assert.ok(ans.reply.includes('উদাহরণ'));
    assert.equal(isXonaNavStubReply(ans.reply), false);

    const navTarget = resolveGuideNavTarget(ans.matchedTabId);
    assert.equal(navTarget?.tab, expectedTabId);
    assert.ok(navTarget?.labelBn.includes(expectedLabel));
  }

  assert.equal(detectXonaReplyLanguage('How do I use attendance?', 'bn'), 'en');
  assert.equal(isXonaNavStubReply('Opened Attendance.'), true);
  assert.equal(isXonaNavStubReply('হাজিরা ট্যাব খুলে দিলাম।'), true);
  assert.equal(
    isXonaNavStubReply('হাজিরা ট্যাবে তারিখ বেছে উপস্থিত/অনুপস্থিত/ছুটি নির্বাচন করে সংরক্ষণ করুন।'),
    false
  );
});

test('Prompt 57: attendance guide includes what it is, date pick, statuses, overtime sub-tab, save, Friday rule, and example', () => {
  const ans = answerXonaFromInAppGuide({
    question: 'হাজিরা tab-এ কীভাবে কাজ করবো?',
    activeTab: 'dashboard',
    lang: 'bn',
  });
  assert.equal(ans.isUnknown, false);
  assert.equal(ans.matchedTabId, 'attendance');
  assert.ok(ans.reply.includes('তারিখ বাছাই'));
  assert.ok(ans.reply.includes('উপস্থিত'));
  assert.ok(ans.reply.includes('অনুপস্থিত'));
  assert.ok(ans.reply.includes('ছুটি'));
  assert.ok(ans.reply.includes('ওভারটাইম'));
  assert.ok(ans.reply.includes('সংরক্ষণ'));
  assert.ok(ans.reply.includes('শুক্রবার'));
  assert.ok(ans.reply.includes('উদাহরণ'));

  // Exact Prompt 57 trigger phrases
  for (const phrase of ['কীভাবে', 'কিভাবে', 'কী করে', 'বুঝিয়ে বলো', 'শেখাও', 'how to use']) {
    assert.equal(isXonaGuideQuestion(phrase), true, `Expected guide trigger: ${phrase}`);
  }
  // Data queries with ? must NOT be swallowed as guide questions
  assert.equal(isXonaGuideQuestion('আমার বেতন কত?'), false);
  assert.equal(isXonaGuideQuestion('হাজিরা কয়দিন?'), false);
});

test('Prompt 58: Bangla voice picker never falls back to English and natural reply helpers vary warmly in Bangla', () => {
  const mixedVoices = [
    { name: 'Google US English Female', lang: 'en-US', voiceURI: 'en-female' },
    { name: 'Microsoft Nabanita Online (Natural) - Bangla', lang: 'bn-BD', voiceURI: 'bn-nabanita' },
    { name: 'Bangla Male', lang: 'bn-BD', voiceURI: 'bn-male' },
  ] as unknown as SpeechSynthesisVoice[];

  // Even if profile was warm_female_en, speaking Bangla MUST pick the bn-BD female voice!
  const pickedBn = pickXonaFemaleVoice(mixedVoices, 'warm_female_en', 'bn');
  assert.equal(pickedBn?.lang, 'bn-BD');
  assert.ok(pickedBn?.name.includes('Nabanita'));

  // If only English voices are installed, return null instead of forcing English voice on Bangla text
  const englishOnly = [
    { name: 'Google US English Female', lang: 'en-US', voiceURI: 'en-female' },
  ] as unknown as SpeechSynthesisVoice[];
  assert.equal(pickXonaFemaleVoice(englishOnly, 'soft_female_bn', 'bn'), null);

  assert.equal(hasBengaliScript('হাজিরা ও ওভারটাইম'), true);
  assert.equal(hasBengaliScript('Hello world'), false);

  const g0 = buildXonaGreeting({ guideLabelBn: 'হাজিরা', guideLabelEn: 'Attendance', lang: 'bn', userName: 'রহিম মিয়া', seed: 0 });
  const g1 = buildXonaGreeting({ guideLabelBn: 'হাজিরা', guideLabelEn: 'Attendance', lang: 'bn', userName: 'রহিম মিয়া', seed: 1 });
  assert.ok(g0.includes('জোনা') && g0.includes('রহিম') && g0.includes('হাজিরা'));
  assert.notEqual(g0, g1);

  const s0 = buildXonaSavedReply('ওভারটাইম ২ ঘণ্টা যোগ হয়েছে', 'bn', 0);
  const s1 = buildXonaSavedReply('ওভারটাইম ২ ঘণ্টা যোগ হয়েছে', 'bn', 1);
  assert.ok(s0.includes('ওভারটাইম ২ ঘণ্টা'));
  assert.notEqual(s0, s1);

  const c0 = buildXonaCancelReply('bn', 0);
  assert.ok(c0.includes('সেভ'));
});

test('Prompt 59: reversible hide/show preference persists per user in localStorage and clears legacy sessionStorage', () => {
  const localMap = new Map<string, string>();
  const sessionMap = new Map<string, string>();
  const prevLocal = (globalThis as any).localStorage;
  const prevSession = (globalThis as any).sessionStorage;
  try {
    (globalThis as any).localStorage = {
      getItem: (k: string) => (localMap.has(k) ? localMap.get(k)! : null),
      setItem: (k: string, v: string) => void localMap.set(k, v),
      removeItem: (k: string) => void localMap.delete(k),
    };
    (globalThis as any).sessionStorage = {
      getItem: (k: string) => (sessionMap.has(k) ? sessionMap.get(k)! : null),
      setItem: (k: string, v: string) => void sessionMap.set(k, v),
      removeItem: (k: string) => void sessionMap.delete(k),
    };

    const keyA = getXonaHiddenStorageKey('worker_a');
    assert.equal(readXonaHiddenPreference('worker_a'), false);

    // Hide persists in localStorage
    writeXonaHiddenPreference('worker_a', true);
    assert.equal(localMap.get(keyA), 'true');
    assert.equal(readXonaHiddenPreference('worker_a'), true);
    // Isolated per user
    assert.equal(readXonaHiddenPreference('worker_b'), false);

    // Legacy sessionStorage true fallback still works before localStorage exists
    sessionMap.set(getXonaHiddenStorageKey('worker_c'), 'true');
    assert.equal(readXonaHiddenPreference('worker_c'), true);

    // Restoring writes 'false' and removes legacy sessionStorage flag
    writeXonaHiddenPreference('worker_c', false);
    assert.equal(readXonaHiddenPreference('worker_c'), false);
    assert.equal(sessionMap.has(getXonaHiddenStorageKey('worker_c')), false);
  } finally {
    (globalThis as any).localStorage = prevLocal;
    (globalThis as any).sessionStorage = prevSession;
  }
});

test('Prompt 60: rich guide formatting, TTS markdown stripping, and sentence-by-sentence streaming splitter', () => {
  const attGuide = resolveActiveXonaGuide('attendance');
  const richBn = formatXonaGuideReply(attGuide, 'bn');
  assert.ok(richBn.includes('### হাজিরা — এটা কী?'));
  assert.ok(richBn.includes('### ধাপে ধাপে ব্যবহার'));
  assert.ok(richBn.includes('**'));
  assert.ok(richBn.includes('> উদাহরণ:'));

  // TTS must strip ALL markdown symbols (headings, bold, dividers, tables, quotes, pipes)
  const messyMarkdown = [
    '### ডিসেম্বর মাসের রিপোর্ট',
    '---',
    '| বিবরণ | হিসাব |',
    '|---|---|',
    '| **মোট খরচ** | ৫০০ টাকা |',
    '> ⚠️ সতর্কতা: এটি আনুমানিক হিসাব।',
  ].join('\n');
  const tts = normalizeTextForXonaTts(messyMarkdown);
  assert.ok(!tts.includes('###'));
  assert.ok(!tts.includes('**'));
  assert.ok(!tts.includes('|'));
  assert.ok(!tts.includes('---'));
  assert.ok(!tts.includes('>'));
  assert.ok(tts.includes('মোট খরচ'));
  assert.ok(tts.includes('৫০০ টাকা'));

  // Streaming sentence splitter releases completed sentences immediately & holds trailing fragment
  const step1 = splitReadySentences('প্রথম বাক্য শেষ। পরের বাক্য এখনো চলছে', 0, false);
  assert.deepEqual(step1.ready, ['প্রথম বাক্য শেষ।']);

  const step2 = splitReadySentences(
    'প্রথম বাক্য শেষ। পরের বাক্য এখনো চলছে এবং শেষ হলো!',
    step1.nextConsumed,
    true
  );
  assert.deepEqual(step2.ready, ['পরের বাক্য এখনো চলছে এবং শেষ হলো!']);
});
test('Prompt 62: language mirror detects Bangla, Banglish, English, and dominant mixed text regardless of app UI lang', () => {
  // Bangla script always mirrors to 'bn' even when fallback ('en' app UI) is English
  assert.equal(detectXonaReplyLanguage('হাজিরা tab-এ কীভাবে কাজ করবো?', 'en'), 'bn');
  assert.equal(detectXonaReplyLanguage('বেতন কত?', 'en'), 'bn');

  // Banglish (Roman Bangla) mirrors to 'bn' even when app UI fallback is 'en'
  assert.equal(detectXonaReplyLanguage('amar beton koto?', 'en'), 'bn');
  assert.equal(detectXonaReplyLanguage('ajke 2 ghonta overtime', 'en'), 'bn');
  assert.equal(detectXonaReplyLanguage('hajira tab kivabe kaj korbo?', 'en'), 'bn');
  assert.equal(detectXonaReplyLanguage('bazar 500 taka', 'en'), 'bn');
  assert.equal(detectXonaReplyLanguage('amar salary koto hoy?', 'en'), 'bn');

  // Pure or dominant English mirrors to 'en' even when fallback is 'bn'
  assert.equal(detectXonaReplyLanguage('How does salary work?', 'bn'), 'en');
  assert.equal(detectXonaReplyLanguage('Open attendance tab', 'bn'), 'en');
  assert.equal(detectXonaReplyLanguage('Today 2 hours overtime', 'bn'), 'en');
  assert.equal(detectXonaReplyLanguage('How do I check my বেতন?', 'bn'), 'en');
  assert.equal(detectXonaReplyLanguage('Hello', 'bn'), 'en');

  // Neutral / numbers-only keeps fallback (default 'bn')
  assert.equal(detectXonaReplyLanguage('1500'), 'bn');
  assert.equal(detectXonaReplyLanguage('2026-12-25', 'bn'), 'bn');

  // Banglish guide question routes directly to grounded Bangla guide
  assert.equal(isXonaGuideQuestion('hajira tab kivabe kaj korbo?'), true);
  const banglishGuide = answerXonaFromInAppGuide({
    question: 'hajira tab kivabe kaj korbo?',
    activeTab: 'dashboard',
    lang: detectXonaReplyLanguage('hajira tab kivabe kaj korbo?', 'en'),
  });
  assert.equal(banglishGuide.isUnknown, false);
  assert.equal(banglishGuide.matchedTabId, 'attendance');
  assert.ok(banglishGuide.reply.includes('হাজিরা'));

  // Default greeting stays Bangla when lang is 'bn' (default session state)
  const greetingBn = buildXonaGreeting({
    guideLabelBn: 'হোম',
    guideLabelEn: 'Home',
    lang: 'bn',
    seed: 0,
  });
  assert.equal(hasBengaliScript(greetingBn), true);
});

test('Prompt 64: Bangla female voice ranking, rate 0.95/pitch 1.05, natural date/taka TTS, and voice prefs persistence', () => {
  // Default Bangla preset uses natural soft rate 0.95 & pitch 1.05
  const def = XONA_VOICE_OPTIONS.find((v) => v.id === 'soft_female_bn');
  assert.equal(def?.langPref, 'bn-BD');
  assert.equal(def?.rate, 0.95);
  assert.equal(def?.pitch, 1.05);

  const voices = [
    { name: 'Google US English', lang: 'en-US', voiceURI: 'en-us' },
    { name: 'Microsoft Bashkar Online (Natural) - Bengali (India)', lang: 'bn-IN', voiceURI: 'bn-in-male' },
    { name: 'Microsoft Tanishaa Online (Natural) - Bengali (India)', lang: 'bn-IN', voiceURI: 'bn-in-tanishaa' },
    { name: 'Microsoft Nabanita Online (Natural) - Bengali (Bangladesh)', lang: 'bn-BD', voiceURI: 'bn-bd-nabanita' },
    { name: 'Microsoft Pradeep Online (Natural) - Bengali (Bangladesh)', lang: 'bn-BD', voiceURI: 'bn-bd-pradeep' },
  ] as unknown as SpeechSynthesisVoice[];

  // Picks bn-BD female Nabanita over male Pradeep/Bashkar
  assert.equal(pickXonaFemaleVoice(voices, 'soft_female_bn', 'bn')?.name, 'Microsoft Nabanita Online (Natural) - Bengali (Bangladesh)');
  // Honors bn-IN profile preference with female Tanishaa (never male Bashkar)
  assert.equal(pickXonaFemaleVoice(voices, 'clear_female_bn', 'bn')?.name, 'Microsoft Tanishaa Online (Natural) - Bengali (India)');
  // Honors explicit admin device voice selection when Bangla
  assert.equal(
    pickXonaFemaleVoice(voices, 'soft_female_bn', 'bn', 'Microsoft Tanishaa Online (Natural) - Bengali (India)')?.name,
    'Microsoft Tanishaa Online (Natural) - Bengali (India)'
  );
  // Ignores English explicit voice for Bangla replies & returns null when no Bangla voice exists
  assert.equal(isBanglaVoiceAvailable(voices), true);
  const enOnly = [{ name: 'Google US English', lang: 'en-US', voiceURI: 'en-us' }] as unknown as SpeechSynthesisVoice[];
  assert.equal(isBanglaVoiceAvailable(enOnly), false);
  assert.equal(pickXonaFemaleVoice(enOnly, 'soft_female_bn', 'bn'), null);

  // Sorted list puts Bangla female voices first
  const listed = listAvailableXonaVoices(voices);
  assert.equal(listed[0].isBangla, true);
  assert.equal(listed[0].isFemale, true);

  // Natural Bangla numbers, dates, currency & zero duplicate "টাকা টাকা"
  const spoken1 = normalizeTextForXonaTts('আজ ২৫ ডিসেম্বর, শুক্রবার — ওটি আয় ৳১২৮ টাকা।', 'bn');
  assert.ok(spoken1.includes('২৫ ডিসেম্বর'));
  assert.ok(spoken1.includes('১২৮ টাকা'));
  assert.ok(!spoken1.includes('৳'));
  assert.ok(!spoken1.includes('টাকা টাকা'));

  const spoken2 = normalizeTextForXonaTts('মোট ৳1,500 এবং ৭৫% উপস্থিতি (**২ ঘণ্টা**)', 'bn');
  assert.ok(spoken2.includes('১৫০০ টাকা'));
  assert.ok(spoken2.includes('৭৫ শতাংশ'));
  assert.ok(!spoken2.includes('**'));
  assert.ok(!spoken2.includes('৳'));

  // Clamp user speed safely
  assert.equal(clampXonaVoiceRate(0.2), 0.75);
  assert.equal(clampXonaVoiceRate(2.0), 1.25);
  assert.equal(clampXonaVoiceRate(0.95), 0.95);

  // Persist user voice prefs & admin device voice cleanly with mock localStorage
  const store = new Map<string, string>();
  const origLocalStorage = (globalThis as any).localStorage;
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };
  try {
    writeXonaVoicePrefs('u_voice_test', { enabled: false, rate: 0.85 });
    const loaded = readXonaVoicePrefs('u_voice_test');
    assert.deepEqual(loaded, { enabled: false, rate: 0.85 });

    writeXonaAdminDeviceVoice('Microsoft Nabanita Online (Natural) - Bengali (Bangladesh)');
    assert.equal(readXonaAdminDeviceVoice(), 'Microsoft Nabanita Online (Natural) - Bengali (Bangladesh)');
  } finally {
    (globalThis as any).localStorage = origLocalStorage;
  }
});

test('Prompt 65: auto-retry (2x), flash->flash-lite fallback, offline guide, accurate health, error sanitization, and message queue', async () => {
  const originalFetch = globalThis.fetch;
  const origLocalStorage = (globalThis as any).localStorage;
  const store = new Map<string, string>();
  (globalThis as any).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  };

  try {
    // 1. Friendly Bangla retrying label & raw error sanitizer
    assert.equal(XONA_RETRYING_BN, 'একটু অপেক্ষা করুন, আবার চেষ্টা করছি…');
    assert.equal(sanitizeXonaErrorForUser('Server temporarily unavailable (503)', 'bn'), XONA_WORKER_DOWN_REPLY_BN);
    assert.equal(sanitizeXonaErrorForUser('Failed to fetch', 'bn'), XONA_WORKER_DOWN_REPLY_BN);
    assert.equal(sanitizeXonaErrorForUser('HTTP 429 quota exceeded', 'bn'), XONA_WORKER_DOWN_REPLY_BN);
    assert.equal(sanitizeXonaErrorForUser('আজকে কাজ সুন্দর হয়েছে।', 'bn'), 'আজকে কাজ সুন্দর হয়েছে।');

    // 2. fetchWithXonaRetry retries twice on 429 & 503 and falls back flash -> flash-lite
    const seenModels: string[] = [];
    const retryEvents: number[] = [];
    let callIdx = 0;
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      callIdx += 1;
      const body = JSON.parse(String(init?.body || '{}'));
      seenModels.push(String(body.model || ''));
      if (callIdx === 1) return new Response('rate limit', { status: 429 });
      if (callIdx === 2) return new Response('unavailable', { status: 503 });
      return new Response(JSON.stringify({ reply: 'অবশ্যই সাহায্য করছি!', model: body.model }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;

    const retryRes = await fetchWithXonaRetry({
      url: 'https://shromik-sathi.sadikulislam45974.workers.dev/xona/chat',
      init: { method: 'POST', headers: { 'Content-Type': 'application/json' } },
      getBodyForAttempt: (_attempt, model) =>
        JSON.stringify({ message: 'হ্যালো', model, fallbackModel: XONA_FALLBACK_MODEL }),
      retryDelaysMs: [1, 1],
      timeoutMs: 2000,
      onRetry: (info) => retryEvents.push(info.attempt),
    });
    assert.equal(retryRes.response?.ok, true);
    assert.equal(retryRes.attempts, 3);
    assert.equal(retryRes.retriedCount, 2);
    assert.deepEqual(retryEvents, [1, 2]);
    assert.deepEqual(seenModels, [XONA_PRIMARY_MODEL, XONA_FALLBACK_MODEL, XONA_FALLBACK_MODEL]);

    // 3. Server completely down: guide works offline (0 fetch calls), free chat retries 2x then returns Bangla
    let serverHits = 0;
    globalThis.fetch = (async () => {
      serverHits += 1;
      return new Response(JSON.stringify({ error: 'Gemini temporarily unavailable' }), {
        status: 503,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch;

    const state = createXonaRuntimeState();
    const offlineGuide = await generateXonaReply(state, {
      question: 'বেতন tab-এ কীভাবে কাজ করবো?',
      activeTab: 'salary',
      lang: 'bn',
      retryDelaysMs: [1, 1],
    });
    assert.equal(offlineGuide.source, 'in_app_guide');
    assert.equal(serverHits, 0);

    const freeDown = await generateXonaReply(state, {
      question: 'আজকে আবহাওয়া কেমন থাকবে?',
      activeTab: 'dashboard',
      lang: 'bn',
      userId: 'worker_offline_test',
      skipLocalGuide: true,
      retryDelaysMs: [1, 1],
    });
    assert.equal(serverHits, 3);
    assert.equal(freeDown.source, 'worker_error');
    assert.equal(freeDown.retriedCount, 2);
    assert.equal(freeDown.retryableError, true);
    assert.ok(hasBengaliScript(freeDown.reply));
    assert.ok(!/temporarily unavailable|503|gemini/i.test(freeDown.reply));

    // 4. Health check accurately flags gemini:false as failed
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ ok: true, service: 'shromik-sathi', gemini: false }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })) as typeof fetch;
    const unhealthy = await testXonaConnection(state, 'admin_uid');
    assert.equal(unhealthy.lastTestStatus, 'failed');
    assert.ok(unhealthy.lastTestMessageBn.includes('অফলাইন গাইড'));

    const healthPayload = buildXonaHealthResponse(state);
    assert.equal(healthPayload.offlineGuideReady, true);
    assert.deepEqual(healthPayload.models, [XONA_PRIMARY_MODEL, XONA_FALLBACK_MODEL]);

    // 5. Persistent offline message queue (dedupe + reload + remove + clear)
    const q1 = enqueueXonaMessage('u_q_test', {
      text: 'আমার একটা সাধারণ প্রশ্ন',
      inputType: 'chat',
      replyLang: 'bn',
      tabId: 'dashboard',
    });
    const qDup = enqueueXonaMessage('u_q_test', {
      text: 'আমার একটা সাধারণ প্রশ্ন',
      inputType: 'chat',
      replyLang: 'bn',
      tabId: 'dashboard',
    });
    assert.equal(q1.id, qDup.id);
    assert.equal(readXonaQueue('u_q_test').length, 1);

    removeXonaQueuedMessage('u_q_test', q1.id);
    assert.equal(readXonaQueue('u_q_test').length, 0);

    enqueueXonaMessage('u_q_test', {
      text: 'আরেকটি প্রশ্ন',
      inputType: 'voice',
      replyLang: 'bn',
      tabId: 'attendance',
    });
    clearXonaQueue('u_q_test');
    assert.equal(readXonaQueue('u_q_test').length, 0);

    // 6. Prompt 66: missing Bangla voice note dismissal persists permanently
    assert.equal(isXonaBnVoiceNoteDismissed(), false);
    dismissXonaBnVoiceNote();
    assert.equal(isXonaBnVoiceNoteDismissed(), true);
  } finally {
    globalThis.fetch = originalFetch;
    (globalThis as any).localStorage = origLocalStorage;
  }
});

test('Prompt 67: 5-turn Bangla conversation maintains context, handles empathy/smalltalk/incomplete input, Call Mode silence loop, and Worker forwards history + userSummary + systemPrompt', async () => {
  // 1. 5-turn Bangla session conversation maintains name & topic memory
  const history: XonaConversationTurn[] = [];
  const turn1 = buildXonaNaturalConversationReply({
    message: 'আমার নাম রফিক',
    history,
    activeTab: 'dashboard',
    replyLang: 'bn',
    seed: 1,
  });
  assert.equal(turn1?.handled, true);
  assert.ok(turn1?.reply.includes('রফিক'));
  history.push({ role: 'user', text: 'আমার নাম রফিক' });
  history.push({ role: 'assistant', text: turn1!.reply });

  const turn2 = buildXonaNaturalConversationReply({
    message: 'আজ খুব ক্লান্ত, মেশিনে অনেক চাপ ছিল',
    history,
    activeTab: 'attendance',
    replyLang: 'bn',
    seed: 2,
  });
  assert.equal(turn2?.handled, true);
  assert.equal(turn2?.category, 'empathy');
  assert.ok(turn2?.reply.includes('রফিক'));
  assert.ok((turn2?.quickReplies?.length || 0) >= 2);
  history.push({ role: 'user', text: 'আজ খুব ক্লান্ত, মেশিনে অনেক চাপ ছিল' });
  history.push({ role: 'assistant', text: turn2!.reply });

  const turn3 = buildXonaNaturalConversationReply({
    message: 'ভাত খেয়েছো?',
    history,
    activeTab: 'dashboard',
    replyLang: 'bn',
    seed: 3,
  });
  assert.equal(turn3?.handled, true);
  assert.ok(turn3?.reply.includes('রফিক'));
  history.push({ role: 'user', text: 'ভাত খেয়েছো?' });
  history.push({ role: 'assistant', text: turn3!.reply });

  const turn4 = buildXonaNaturalConversationReply({
    message: 'আমার নাম কি মনে আছে?',
    history,
    activeTab: 'salary',
    replyLang: 'bn',
    seed: 4,
  });
  assert.equal(turn4?.handled, true);
  assert.equal(turn4?.category, 'memory');
  assert.ok(turn4?.reply.includes('রফিক'));
  history.push({ role: 'user', text: 'আমার নাম কি মনে আছে?' });
  history.push({ role: 'assistant', text: turn4!.reply });

  const turn5 = buildXonaNaturalConversationReply({
    message: 'আমি একটু আগে কি বললাম?',
    history,
    activeTab: 'salary',
    replyLang: 'bn',
    seed: 5,
  });
  assert.equal(turn5?.handled, true);
  assert.equal(turn5?.category, 'memory');
  assert.ok(turn5?.reply.includes('রফিক'));

  // 2. Incomplete input asks one short friendly clarifying question (never dead end)
  const inc = buildXonaNaturalConversationReply({
    message: 'একটা জিনিস',
    history,
    activeTab: 'expenses',
    replyLang: 'bn',
  });
  assert.equal(inc?.handled, true);
  assert.equal(inc?.category, 'clarify');
  assert.ok((inc?.quickReplies?.length || 0) >= 3);

  // 3. Call Mode silence recovery loop nudges gently twice with "বলুন, শুনছি" then rests calmly
  const s1 = evaluateCallModeSilenceStep({ currentStreak: 0, lang: 'bn' });
  assert.equal(s1.action, 'nudge_and_listen');
  assert.equal(s1.nextStreak, 1);
  assert.equal(s1.promptText, 'বলুন, শুনছি');

  const s2 = evaluateCallModeSilenceStep({ currentStreak: s1.nextStreak, lang: 'bn' });
  assert.equal(s2.action, 'nudge_and_listen');
  assert.equal(s2.nextStreak, 2);

  const s3 = evaluateCallModeSilenceStep({ currentStreak: s2.nextStreak, lang: 'bn' });
  assert.equal(s3.action, 'rest_idle');
  assert.ok(s3.promptText.includes('মাইক'));

  // 4. Privacy-safe user summary & Worker system prompt rules
  const summary = buildXonaUserDataSummary({
    todayISO: '2026-12-25',
    currentMonthISO: '2026-12',
    selectedMonth: '2026-12',
    profile: {
      userId: 'rafiq_u1',
      fullName: 'রফিক ইসলাম',
      photoUrl: '',
      phone: '01700000000',
      address: 'গাজীপুর',
      emergencyContact: '',
      factoryName: 'ABC Knit',
      factoryBranch: '',
      department: 'সুইং',
      designation: 'অপারেটর',
      employeeId: 'E-101',
      employmentType: 'permanent',
      joiningDate: '2025-01-01',
      salaryGrade: '4',
      basicSalary: 12000,
      houseRentAllowance: 3000,
      medicalAllowance: 750,
      transportAllowance: 450,
      foodAllowance: 1250,
      attendanceBonus: 500,
      grossSalary: 18500,
      otWageBase: 'basic',
      otDivisor: 208,
      otMultiplier: 2,
      effectiveFrom: '2025-01-01',
      language: 'bn',
      privacyConsent: true,
    },
    overtime: [
      {
        id: 'ot1',
        userId: 'rafiq_u1',
        date: '2026-12-24',
        month: '2026-12',
        startTime: '17:00',
        endTime: '19:00',
        breakMinutes: 0,
        totalMinutes: 120,
        approvedHours: 2,
        basicSalarySnapshot: 12000,
        divisorSnapshot: 208,
        multiplierSnapshot: 2,
        hourlyRateSnapshot: 115.38,
        estimatedEarnings: 230.76,
        notes: '২ ঘণ্টা ওভারটাইম',
      },
    ],
    salaryRecords: [],
    payments: [],
    attendance: [
      {
        id: 'att1',
        userId: 'rafiq_u1',
        date: '2026-12-24',
        month: '2026-12',
        status: 'present',
        leaveCategory: 'none',
        checkIn: '08:00',
        checkOut: '17:00',
        notes: '',
      },
    ],
    expenses: [
      {
        id: 'exp1',
        userId: 'rafiq_u1',
        date: '2026-12-24',
        month: '2026-12',
        category: 'food',
        amount: 250,
        description: 'চাল',
      },
    ],
    loans: [],
    reminders: [],
    alarms: [],
  });
  assert.ok(summary.includes('Name=রফিক'));
  assert.ok(summary.includes('Overtime: 2h'));
  assert.ok(summary.includes('Expenses: 250 BDT'));
  assert.ok(!summary.includes('01700000000')); // privacy-safe: never includes phone

  const sysPrompt = buildXonaWorkerSystemPrompt({
    lang: 'bn',
    activeTab: 'salary',
    userSummary: summary,
  });
  assert.ok(sysPrompt.includes('জোনা'));
  assert.ok(sysPrompt.includes('NEVER invent'));
  assert.ok(sysPrompt.includes('Name=রফিক'));

  // 5. generateXonaReply sends history, userSummary, activeTab, and systemPrompt to Worker
  const origFetch = globalThis.fetch;
  let capturedBody: Record<string, unknown> | null = null;
  try {
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body || '{}'));
      return new Response(
        JSON.stringify({ reply: 'রফিক ভাই, আপনার কথা শুনে ভালো লাগলো!' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    const state = createXonaRuntimeState();
    const res = await generateXonaReply(state, {
      question: 'আগামী মাসে একটু টাকা জমাতে চাই, কোন পরামর্শ দেবেন?',
      activeTab: 'expenses',
      lang: 'bn',
      userId: 'rafiq_u1',
      skipLocalGuide: true,
      history,
      userSummary: summary,
      systemPrompt: sysPrompt,
    });
    assert.equal(res.source, 'external_xona');
    assert.ok(capturedBody !== null);
    assert.equal((capturedBody as any).activeTab, 'expenses');
    assert.equal((capturedBody as any).userSummary, summary);
    assert.equal((capturedBody as any).systemPrompt, sysPrompt);
    assert.equal((capturedBody as any).history.length, history.length);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Prompt 69: Bangla & Banglish greetings/smalltalk answer locally instantly with 0 server calls and never hit Worker error', async () => {
  const greetingsBn = [
    'হাই',
    'হ্যালো',
    'হেলো',
    'সালাম',
    'সালাম আলাইকুম',
    'আসসালামু আলাইকুম',
    'কেমন আছ',
    'কেমন আছো?',
    'হাই জোনা, কেমন আছো?',
    'ধন্যবাদ',
    'ধন্যবাদ জোনা',
    'assalamu alaikum',
    'kemon acho',
    'dhonnobad',
  ];

  const origFetch = globalThis.fetch;
  let fetchCalls = 0;
  try {
    globalThis.fetch = (async () => {
      fetchCalls += 1;
      return new Response('Service Unavailable', { status: 503 });
    }) as typeof fetch;

    const state = createXonaRuntimeState();
    for (const phrase of greetingsBn) {
      assert.equal(detectXonaReplyLanguage(phrase, 'bn'), 'bn');
      assert.equal(isXonaSmallTalkOrGreeting(phrase), true);

      const localConv = buildXonaNaturalConversationReply({
        message: phrase,
        history: [],
        activeTab: 'salary',
        replyLang: 'bn',
      });
      assert.equal(localConv?.handled, true);
      assert.equal(localConv?.category, 'smalltalk');
      assert.ok(hasBengaliScript(localConv?.reply || ''));

      // Even if skipLocalGuide is true and server/Worker is completely down, generateXonaReply MUST answer locally!
      const serverRes = await generateXonaReply(state, {
        question: phrase,
        activeTab: 'salary',
        lang: 'bn',
        skipLocalGuide: true,
      });
      assert.equal(serverRes.source, 'in_app_guide');
      assert.equal(serverRes.isUnknown, false);
      assert.ok(!/temporarily unavailable/i.test(serverRes.reply));
      assert.ok(hasBengaliScript(serverRes.reply));
    }
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
  }

  // Non-repeating greeting variations across turns
  const first = buildXonaNaturalConversationReply({
    message: 'হাই',
    history: [],
    activeTab: 'dashboard',
    replyLang: 'bn',
    seed: 1,
  });
  const second = buildXonaNaturalConversationReply({
    message: 'হাই',
    history: [{ role: 'assistant', text: first?.reply || '' }],
    activeTab: 'dashboard',
    replyLang: 'bn',
    seed: 1,
  });
  assert.ok(first?.reply && second?.reply);
  assert.notEqual(first.reply, second.reply);

  // Stale clarification state never hijacks greetings
  const parsedGreeting = parseXonaIntent(
    'সালাম জোনা',
    {
      todayISO: '2026-12-25',
      currentMonthISO: '2026-12',
      selectedMonth: '2026-12',
      profile: {
        userId: 'u1',
        fullName: 'রফিক',
        photoUrl: '',
        phone: '',
        address: '',
        emergencyContact: '',
        factoryName: '',
        factoryBranch: '',
        department: '',
        designation: '',
        employeeId: '',
        employmentType: 'permanent',
        joiningDate: '2025-01-01',
        salaryGrade: '4',
        basicSalary: 12000,
        houseRentAllowance: 3000,
        medicalAllowance: 750,
        transportAllowance: 450,
        foodAllowance: 1250,
        attendanceBonus: 500,
        grossSalary: 18500,
        otWageBase: 'basic',
        otDivisor: 208,
        otMultiplier: 2,
        effectiveFrom: '2025-01-01',
        language: 'bn',
        privacyConsent: true,
      },
      overtime: [],
      salaryRecords: [],
      payments: [],
      attendance: [],
      expenses: [],
      loans: [],
      reminders: [],
      alarms: [],
    },
    {
      questionBn: 'কত টাকা খরচ?',
      questionEn: 'How much expense?',
      pendingKind: 'expense',
    }
  );
  assert.equal(parsedGreeting.type, 'none');
});

test('Prompt 69: Worker v3 receives tabContext, workerVersion=3, 5-turn history, and patient non-repeat systemPrompt', async () => {
  const tabCtx = buildXonaTabContext('salary');
  assert.equal(tabCtx.tabId, 'salary');
  assert.ok(tabCtx.stepsBn.length >= 2);

  const sysPrompt = buildXonaWorkerSystemPrompt({
    lang: 'bn',
    activeTab: 'salary',
  });
  assert.ok(sysPrompt.includes(tabCtx.stepsBn[0]));
  assert.ok(/NEVER repeat/i.test(sysPrompt));

  const fiveTurnHistory: XonaConversationTurn[] = [
    { role: 'user', text: 'হাই জোনা' },
    { role: 'assistant', text: 'হ্যালো! আমি জোনা, বলুন কী সাহায্য করবো?' },
    { role: 'user', text: 'আমার নাম রফিক, আমি ৫ নম্বর লাইনে কাজ করি' },
    { role: 'assistant', text: 'মনে রাখলাম রফিক!' },
    { role: 'user', text: 'আগামী মাসে টাকা জমাতে চাই' },
  ];

  const origFetch = globalThis.fetch;
  let capturedBody: Record<string, any> = {};
  let hasCaptured = false;
  try {
    globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedBody = JSON.parse(String(init?.body || '{}'));
      hasCaptured = true;
      return new Response(
        JSON.stringify({ reply: 'রফিক ভাই, প্রতি সপ্তাহে আলাদা সঞ্চয় লক্ষ্য ঠিক করতে পারেন।' }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    }) as typeof fetch;

    const state = createXonaRuntimeState();
    const res = await generateXonaReply(state, {
      question: 'আগামী মাসে সঞ্চয়ের ভালো উপায় কী?',
      activeTab: 'salary',
      lang: 'bn',
      skipLocalGuide: true,
      history: fiveTurnHistory,
      systemPrompt: sysPrompt,
    });
    assert.equal(res.source, 'external_xona');
    assert.equal(hasCaptured, true);
    assert.equal(capturedBody.workerVersion, 3);
    assert.equal(capturedBody.tabContext?.tabId, 'salary');
    assert.ok(Array.isArray(capturedBody.tabContext?.stepsBn));
    assert.equal(capturedBody.history?.length, 5);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Prompt 70: Xona UI bug audit — no mode tabs, chat default, 48px header call icon, call+chat below, and full 14-point audit', () => {
  const widgetSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/XonaAssistantWidget.tsx'),
    'utf8'
  );
  const actionCardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/XonaActionCard.tsx'),
    'utf8'
  );
  const tourOverlaySrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/XonaDemoTourOverlay.tsx'),
    'utf8'
  );

  // 1. Mode switcher tab bar MUST be gone; default open = chat; header right = 48px call icon only
  assert.ok(!widgetSrc.includes('xona-chat-mode-btn'));
  assert.ok(!widgetSrc.includes('xona-call-mode-btn'));
  assert.ok(!widgetSrc.includes('কল মোড (কথা)'));
  assert.ok(widgetSrc.includes("useState<XonaViewMode>('chat')"));
  assert.ok(widgetSrc.includes('data-testid="xona-call-toggle-btn"'));
  assert.ok(widgetSrc.includes("? 'কল করুন'"));
  assert.ok(widgetSrc.includes('w-12 h-12 rounded-full'));

  // 2. Call view sits above live chat (never replaces xona-messages-list or xona-text-input)
  const callViewIdx = widgetSrc.indexOf('data-testid="xona-call-view"');
  const messagesListIdx = widgetSrc.indexOf('data-testid="xona-messages-list"');
  const textInputIdx = widgetSrc.indexOf('data-testid="xona-text-input"');
  assert.ok(callViewIdx > 0 && messagesListIdx > callViewIdx && textInputIdx > messagesListIdx);
  assert.ok(widgetSrc.includes('data-testid="xona-call-end-btn"'));

  // 3. Bug audit checks across widget, action card, and demo tour overlay
  assert.ok(widgetSrc.includes('isXonaBnVoiceNoteDismissed()'));
  assert.ok(widgetSrc.includes('shromik_sathi_xona_bn_voice_note_seen'));
  assert.ok(widgetSrc.includes('data-testid="xona-hide-btn"'));
  assert.ok(widgetSrc.includes('data-testid="xona-edge-tab"'));
  assert.ok(widgetSrc.includes('data-testid="xona-stop-btn"'));
  assert.ok(widgetSrc.includes('visualViewportHeight'));
  assert.ok(widgetSrc.includes('activeTourRef.current'));
  assert.ok(widgetSrc.includes('setIsOpen(false)') && widgetSrc.includes('handleCloseTour'));
  assert.ok(widgetSrc.includes('dark:bg-slate-900'));
  assert.ok(actionCardSrc.includes('recomputeXonaProposalForDate'));
  assert.ok(actionCardSrc.includes('dark:bg-slate-800'));
  assert.ok(tourOverlaySrc.includes('prefersReducedMotion'));
  assert.ok(tourOverlaySrc.includes('dark:bg-slate-900'));

  // 4. Runtime check: one-time voice note dismissal persists across calls
  const store: Record<string, string> = {};
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      store[k] = String(v);
    },
    removeItem: (k: string) => {
      delete store[k];
    },
  };
  assert.equal(isXonaBnVoiceNoteDismissed(), false);
  dismissXonaBnVoiceNote();
  assert.equal(isXonaBnVoiceNoteDismissed(), true);
});

test('Prompt 71: typo-tolerant guide, broken Banglish greeting/language mirror, unintelligible detection, and polite ask-once unknown reply with chips', () => {
  // 1. Typo & missing-space normalizer + fuzzy guide matching
  assert.ok(normalizeBanglishForIntent('আজ২ঘন্টাওটি').includes('২ ঘণ্টা ওটি'));
  assert.equal(detectXonaReplyLanguage('amr beton kto?', 'en'), 'bn');
  assert.equal(detectXonaReplyLanguage('ajk ovartim 2 gonta', 'en'), 'bn');
  assert.equal(detectXonaReplyLanguage('How does atendance work?', 'bn'), 'en');

  const g1 = answerXonaFromInAppGuide({
    question: 'কিবাবে বেতণ হিশাব করে?',
    activeTab: 'dashboard',
    lang: 'bn',
  });
  assert.equal(g1.isUnknown, false);
  assert.equal(g1.matchedTabId, 'salary');

  const g2 = answerXonaFromInAppGuide({
    question: 'atendance tab kivab kaj korbo?',
    activeTab: 'dashboard',
    lang: 'bn',
  });
  assert.equal(g2.isUnknown, false);
  assert.equal(g2.matchedTabId, 'attendance');

  const g3 = answerXonaFromInAppGuide({
    question: 'ক্যাল্কুলেটর কীভাবে ব্যবহার করবো?',
    activeTab: 'dashboard',
    lang: 'bn',
  });
  assert.equal(g3.isUnknown, false);
  assert.equal(g3.matchedTabId, 'calculator');

  // 2. Broken Banglish / STT greetings answered locally without Worker
  assert.equal(isXonaSmallTalkOrGreeting('hlo jona'), true);
  assert.equal(isXonaSmallTalkOrGreeting('slm apu kmn aco'), true);
  assert.equal(isXonaSmallTalkOrGreeting('thnx'), true);

  // 3. Truly unintelligible inputs vs real free-chat questions
  assert.equal(isXonaUnintelligibleInput('asdfgh'), true);
  assert.equal(isXonaUnintelligibleInput('???'), true);
  assert.equal(isXonaUnintelligibleInput('কখগঘঙ'), true);
  assert.equal(isXonaUnintelligibleInput('আজকে আবহাওয়া কেমন থাকবে?'), false);
  assert.equal(isXonaUnintelligibleInput('কীভাবে সেলাই মেশিনে কাজ করবো?'), false);

  // 4. Polite unknown reply asks exact Bangla phrase ONCE with clickable chips, and varies on back-to-back turn
  const firstAsk = buildXonaPoliteUnknownReply({
    history: [],
    activeTab: 'attendance',
    replyLang: 'bn',
  });
  assert.equal(firstAsk.reply, XONA_POLITE_UNKNOWN_BN);
  assert.equal(firstAsk.reply, 'দুঃখিত, ঠিক বুঝতে পারিনি — আরেকবার বলবেন?');
  assert.equal(firstAsk.isRepeat, false);
  assert.ok(firstAsk.quickReplies.length >= 3);

  const secondAsk = buildXonaPoliteUnknownReply({
    history: [
      { role: 'user', text: 'asdfgh' },
      { role: 'assistant', text: firstAsk.reply },
    ],
    activeTab: 'attendance',
    replyLang: 'bn',
  });
  assert.equal(secondAsk.isRepeat, true);
  assert.notEqual(secondAsk.reply, firstAsk.reply);
  assert.ok(secondAsk.quickReplies.length >= 3);

  // 5. Worker systemPrompt includes Prompt 71 typo tolerance & ask-once rule
  const sys = buildXonaWorkerSystemPrompt({
    lang: 'bn',
    activeTab: 'dashboard',
  });
  assert.ok(sys.includes('ঠিক বুঝতে পারিনি'));
});







