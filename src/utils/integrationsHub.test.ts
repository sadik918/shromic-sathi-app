import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FUTURE_INTEGRATION_SLOTS,
  REAL_INTEGRATION_CATALOG,
  getIntegrationBadgeMeta,
  getUnifiedIntegrationStatusMeta,
  resolveIntegrationBadge,
} from './integrationsHub';
import {
  buildIntegrationsHubOverview,
  buildPublicIntegrationsStatus,
  createIntegrationsHubState,
  disconnectExtraIntegration,
  disconnectPayVerifyState,
  disconnectXonaState,
  testExtraIntegrationConnection,
  updateExtraIntegrationAdminConfig,
} from './integrationsHubServer';
import { createPayVerifyRuntimeState as createPayVerifyState } from './payverifyServer';
import { createXonaRuntimeState, generateXonaReply } from './xonaServer';

test('Integrations Hub catalog has 4 active integrations and 3 honest শীঘ্রই future slots', () => {
  assert.deepEqual(
    REAL_INTEGRATION_CATALOG.map((c) => c.id),
    ['payverify', 'xona', 'xadik_ai', 'sendx_bd']
  );
  assert.equal(FUTURE_INTEGRATION_SLOTS.length, 3);
  assert.equal(resolveIntegrationBadge({ enabled: false, hasCredentials: true }), 'disabled');
  assert.equal(resolveIntegrationBadge({ enabled: true, hasCredentials: false }), 'not_connected');
  assert.equal(resolveIntegrationBadge({ enabled: true, hasCredentials: true }), 'connected');
  assert.equal(
    resolveIntegrationBadge({ enabled: true, hasCredentials: true, lastTestStatus: 'untested' }),
    'not_connected'
  );
  assert.equal(
    resolveIntegrationBadge({ enabled: true, hasCredentials: true, lastTestStatus: 'failed' }),
    'not_connected'
  );
  assert.equal(
    resolveIntegrationBadge({ enabled: true, hasCredentials: true, lastTestStatus: 'ok' }),
    'connected'
  );
  assert.equal(getIntegrationBadgeMeta('connected', 'bn').label, 'সংযুক্ত');
  assert.equal(getIntegrationBadgeMeta('not_connected', 'bn').label, 'সংযুক্ত নয়');
  assert.equal(getIntegrationBadgeMeta('disabled', 'bn').label, 'বন্ধ');
});

test('getUnifiedIntegrationStatusMeta prevents ON + Not Connected contradictions', () => {
  const noKeyOff = getUnifiedIntegrationStatusMeta({
    enabled: false,
    hasCredentials: false,
    lastTestStatus: 'untested',
    lang: 'bn',
  });
  assert.equal(noKeyOff.canShowAsLive, false);
  assert.equal(noKeyOff.label, 'বন্ধ (অপরীক্ষিত)');

  const noKeyOn = getUnifiedIntegrationStatusMeta({
    enabled: true,
    hasCredentials: false,
    lastTestStatus: 'untested',
    lang: 'bn',
  });
  assert.equal(noKeyOn.canShowAsLive, false);
  assert.equal(noKeyOn.label, 'কী সেট নেই');

  const untestedWithKey = getUnifiedIntegrationStatusMeta({
    enabled: true,
    hasCredentials: true,
    lastTestStatus: 'untested',
    lang: 'bn',
  });
  assert.equal(untestedWithKey.canShowAsLive, false);
  assert.equal(untestedWithKey.label, 'অপরীক্ষিত');

  const failedWithKey = getUnifiedIntegrationStatusMeta({
    enabled: true,
    hasCredentials: true,
    lastTestStatus: 'failed',
    lang: 'bn',
  });
  assert.equal(failedWithKey.canShowAsLive, false);
  assert.equal(failedWithKey.label, 'টেস্ট ব্যর্থ');

  const offButTested = getUnifiedIntegrationStatusMeta({
    enabled: false,
    hasCredentials: true,
    lastTestStatus: 'ok',
    lang: 'bn',
  });
  assert.equal(offButTested.canShowAsLive, false);
  assert.equal(offButTested.label, 'বন্ধ (সংযুক্ত)');

  const live = getUnifiedIntegrationStatusMeta({
    enabled: true,
    hasCredentials: true,
    lastTestStatus: 'ok',
    lang: 'bn',
  });
  assert.equal(live.canShowAsLive, true);
  assert.equal(live.label, 'চালু ও সংযুক্ত');
});

test('XADIK AI and SendX BD mask keys, preserve keys on blank edit, reject unsafe URLs, and disconnect cleanly', async () => {
  const hub = createIntegrationsHubState();

  const badUrl = updateExtraIntegrationAdminConfig(
    hub,
    'xadik_ai',
    { apiBaseUrl: 'http://insecure.example.com' },
    'admin_1'
  );
  assert.equal(badUrl.ok, false);

  const saved = updateExtraIntegrationAdminConfig(
    hub,
    'xadik_ai',
    {
      enabled: true,
      apiBaseUrl: 'https://api.xadik.example.com/v1',
      apiKey: 'xadik_secret_key_98765',
      secondaryValue: 'xadik-support-v1',
    },
    'admin_1'
  );
  assert.equal(saved.ok, true);
  assert.equal(saved.status.hasApiKey, true);
  assert.ok(!saved.status.apiKeyMasked.includes('98765_full'));
  assert.ok(saved.status.apiKeyMasked.includes('•'));
  assert.equal(saved.status.auditLogs.length, 1);

  // Blank edit preserves existing saved key
  const kept = updateExtraIntegrationAdminConfig(
    hub,
    'xadik_ai',
    { enabled: true, apiKey: '' },
    'admin_1'
  );
  assert.equal(kept.ok, true);
  assert.equal(kept.status.hasApiKey, true);

  // Missing API key on SendX BD yields real failed test badge honestly
  const sendxFail = await testExtraIntegrationConnection(hub, 'sendx_bd', 'admin_1');
  assert.equal(sendxFail.lastTestStatus, 'failed');
  assert.ok(sendxFail.lastTestMessageBn.includes('API কী'));

  // Disconnect clears saved key, sets OFF, and records audit
  const disc = disconnectExtraIntegration(hub, 'xadik_ai', 'admin_1');
  assert.equal(disc.enabled, false);
  assert.equal(disc.hasApiKey, false);
  assert.equal(disc.apiBaseUrl, '');
  assert.equal(disc.lastTestStatus, 'untested');
  assert.equal(disc.auditLogs[0].action, 'disconnected');
});

test('Unified Hub overview counts, public status privacy, and PayVerify/Xona disconnect work cleanly', () => {
  const pv = createPayVerifyState();
  const xona = createXonaRuntimeState();
  const hub = createIntegrationsHubState();

  pv.config.enabled = true;
  pv.config.storeId = 'STORE_1';
  pv.config.apiKey = 'pv_secret_123456';
  xona.config.enabled = true;
  xona.config.connectionKey = 'xona_secret_123456';
  xona.config.lastTestStatus = 'ok';

  const overview = buildIntegrationsHubOverview({ payverify: pv, xona, hub });
  assert.equal(overview.ok, true);
  assert.equal(overview.counts.total, 4);
  assert.equal(overview.counts.connected, 2);
  assert.equal(overview.counts.enabled, 2);
  assert.equal(overview.counts.disabled, 2);

  // Public status NEVER leaks keys or URLs
  const pub = buildPublicIntegrationsStatus({ payverify: pv, xona, hub });
  const serialized = JSON.stringify(pub);
  assert.ok(!serialized.includes('pv_secret_123456'));
  assert.ok(!serialized.includes('xona_secret_123456'));
  assert.equal(pub.payverify.enabled, true);
  assert.equal(pub.xona.configured, true);

  // Disconnect PayVerify & Xona cleanly
  disconnectPayVerifyState(pv, 'admin_1');
  disconnectXonaState(xona, 'admin_1');
  assert.equal(pv.config.enabled, false);
  assert.equal(pv.config.apiKey, '');
  assert.equal(xona.config.enabled, false);
  assert.equal(xona.config.connectionKey, '');
});

test('Xona chat replies increment real Hub session count accurately', async () => {
  const pv = createPayVerifyState();
  const xona = createXonaRuntimeState();
  const hub = createIntegrationsHubState();

  await generateXonaReply(xona, {
    question: 'হাজিরা কীভাবে দিব?',
    activeTab: 'attendance',
    lang: 'bn',
  });
  await generateXonaReply(xona, {
    question: 'completely unknown xyz query',
    activeTab: 'dashboard',
    lang: 'en',
  });

  const overview = buildIntegrationsHubOverview({ payverify: pv, xona, hub });
  const xonaCard = overview.cards.find((c) => c.id === 'xona');
  assert.ok(xonaCard);
  assert.equal(xonaCard.stats[0].value, 2);
  assert.equal(xonaCard.stats[1].value, 2);
});
