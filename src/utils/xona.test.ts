import test from 'node:test';
import assert from 'node:assert/strict';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DEFAULT_VOICE,
  XONA_TAB_GUIDES,
  XONA_UNKNOWN_REPLY_BN,
  answerXonaFromInAppGuide,
  buildXonaCancelReply,
  buildXonaGreeting,
  buildXonaSavedReply,
  detectXonaReplyLanguage,
  formatXonaGuideReply,
  getXonaHiddenStorageKey,
  hasBengaliScript,
  isXonaGuideQuestion,
  isXonaNavStubReply,
  normalizeTextForXonaTts,
  pickXonaFemaleVoice,
  readXonaHiddenPreference,
  resolveActiveXonaGuide,
  resolveGuideNavTarget,
  splitReadySentences,
  writeXonaHiddenPreference,
} from './xonaGuide.ts';
import {
  buildXonaAdminStatus,
  buildXonaPublicConfig,
  createXonaRuntimeState,
  generateXonaReply,
  testXonaConnection,
  updateXonaAdminConfig,
} from './xonaServer.ts';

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




