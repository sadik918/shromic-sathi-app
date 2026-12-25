import test from 'node:test';
import assert from 'node:assert/strict';
import {
  XONA_ASSISTANT_NAME_BN,
  XONA_DEFAULT_VOICE,
  XONA_TAB_GUIDES,
  XONA_UNKNOWN_REPLY_BN,
  answerXonaFromInAppGuide,
  normalizeTextForXonaTts,
  pickXonaFemaleVoice,
  resolveActiveXonaGuide,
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

test('Admin Xona config masks connection key, preserves key on blank edit, and hides button when OFF', async () => {
  const state = createXonaRuntimeState();
  const saved = updateXonaAdminConfig(state, 'admin_uid', {
    enabled: false,
    voiceProfile: 'soft_female_bn',
    connectionKey: 'xona_secret_key_9876',
  });
  assert.equal(saved.ok, true);
  if (!saved.ok) return;

  const adminStatus = buildXonaAdminStatus(state);
  assert.equal(adminStatus.hasConnectionKey, true);
  assert.equal(adminStatus.connectionKeyMasked, '••••9876');
  assert.ok(!JSON.stringify(adminStatus).includes('xona_secret_key_9876'));

  // Blank edit preserves key
  updateXonaAdminConfig(state, 'admin_uid', { enabled: false, connectionKey: '' });
  assert.equal(buildXonaAdminStatus(state).connectionKeyMasked, '••••9876');

  const pub = buildXonaPublicConfig(state);
  assert.equal(pub.enabled, false);
  assert.equal(pub.assistantNameBn, 'জোনা');
  assert.ok(!JSON.stringify(pub).includes('xona_secret_key_9876'));

  // Missing external Base URL reports honest failure
  const tested = await testXonaConnection(state, 'admin_uid');
  assert.equal(tested.lastTestStatus, 'failed');

  // Grounded reply works cleanly even without external API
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

test('Soft female voice picker prefers matching Bengali female voices', () => {
  const fakeVoices = [
    { name: 'Google US English Male', lang: 'en-US', voiceURI: 'en-male' },
    { name: 'Bangla Female Natural', lang: 'bn-BD', voiceURI: 'bn-female' },
    { name: 'Bangla Male', lang: 'bn-BD', voiceURI: 'bn-male' },
  ] as unknown as SpeechSynthesisVoice[];

  const picked = pickXonaFemaleVoice(fakeVoices, 'soft_female_bn');
  assert.equal(picked?.name, 'Bangla Female Natural');
});
