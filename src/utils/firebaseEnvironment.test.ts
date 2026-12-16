import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PRODUCTION_FIREBASE_CONFIG,
  TEST_MODE_BANNER_TEXT_BN,
  classifyFirebaseEnvironmentSetupError,
  formatEnvironmentDocumentTitle,
  isProductionHostname,
  isTestHostname,
  normalizeHostname,
  resolveFirebaseEnvironmentName,
  selectFirebaseEnvironment,
  type FirebaseEnvironmentConfig,
} from './firebaseEnvironment';
import { buildEmptyProductionAdminStore } from './adminLogic';

const testAppletConfigPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const TEST_APPLET_CONFIG = JSON.parse(
  fs.readFileSync(testAppletConfigPath, 'utf8')
) as FirebaseEnvironmentConfig;

test('PRODUCTION hostnames select production project and (default) Firestore database', () => {
  for (const host of ['shromik-sathi.web.app', 'shromik-sathi.firebaseapp.com']) {
    assert.equal(resolveFirebaseEnvironmentName(host), 'production');
    assert.equal(isProductionHostname(host), true);
    assert.equal(isTestHostname(host), false);

    const selected = selectFirebaseEnvironment(host, TEST_APPLET_CONFIG);
    assert.equal(selected.env, 'production');
    assert.equal(selected.isProduction, true);
    assert.equal(selected.isTest, false);
    assert.equal(selected.config.projectId, 'shromik-sathi');
    assert.equal(selected.config.apiKey, PRODUCTION_FIREBASE_CONFIG.apiKey);
    assert.equal(selected.config.authDomain, 'shromik-sathi.firebaseapp.com');
    assert.equal(selected.config.storageBucket, 'shromik-sathi.firebasestorage.app');
    assert.equal(selected.config.appId, PRODUCTION_FIREBASE_CONFIG.appId);
    assert.equal(selected.config.measurementId, 'G-XML6B2PFNH');
    assert.equal(selected.firestoreDatabaseId, undefined);
  }
});

test('hostname normalization handles uppercase, whitespace, ports, and trailing dots safely', () => {
  assert.equal(normalizeHostname('  SHROMIK-SATHI.WEB.APP. '), 'shromik-sathi.web.app');
  assert.equal(resolveFirebaseEnvironmentName('SHROMIK-SATHI.FIREBASEAPP.COM:443'), 'production');
  assert.equal(resolveFirebaseEnvironmentName('  shromik-sathi.web.app  '), 'production');
});

test('TEST, preview, localhost, unknown, and spoofed hostnames fail-safe to TEST config', () => {
  const nonProdHostnames: Array<string | null | undefined> = [
    'gen-lang-client-0524311670.web.app',
    'gen-lang-client-0524311670.firebaseapp.com',
    'localhost',
    '127.0.0.1',
    'ais-dev-fq3f7edpt2rlmj23ujkcch-759429489088.asia-southeast1.run.app',
    'unknown-preview-host.example.com',
    'shromik-sathi.web.app.evil.com',
    'evil-shromik-sathi.web.app',
    'shromik-sathi--pr-12.web.app',
    '',
    null,
    undefined,
  ];

  for (const host of nonProdHostnames) {
    assert.equal(
      resolveFirebaseEnvironmentName(host ?? ''),
      'test',
      `Expected hostname "${String(host)}" to resolve to test`
    );
    assert.equal(isProductionHostname(host ?? ''), false);
    assert.equal(isTestHostname(host ?? ''), true);

    const selected = selectFirebaseEnvironment(host ?? '', TEST_APPLET_CONFIG);
    assert.equal(selected.env, 'test');
    assert.equal(selected.isProduction, false);
    assert.equal(selected.isTest, true);
    assert.equal(selected.config.projectId, 'gen-lang-client-0524311670');
    assert.equal(selected.config.apiKey, TEST_APPLET_CONFIG.apiKey);
    assert.equal(
      selected.firestoreDatabaseId,
      'ai-studio-bcf4f937-8686-4b7f-8375-af9589cd1cf0'
    );
  }
});

test('document title and TEST banner label formatting work for TEST vs PRODUCTION', () => {
  const baseTitle = 'শ্রমিক সাথী (Shromik Sathi) — গার্মেন্টস শ্রমিক সহকারী';
  assert.equal(formatEnvironmentDocumentTitle(baseTitle, 'test'), `[TEST] ${baseTitle}`);
  assert.equal(
    formatEnvironmentDocumentTitle(`[TEST] ${baseTitle}`, 'test'),
    `[TEST] ${baseTitle}`
  );
  assert.equal(formatEnvironmentDocumentTitle(`[TEST] ${baseTitle}`, 'production'), baseTitle);
  assert.equal(TEST_MODE_BANNER_TEXT_BN, 'টেস্ট মোড — আসল ব্যবহারকারী নয়');
});

test('classifyFirebaseEnvironmentSetupError detects missing Auth/Firestore without false-positives on permission-denied', () => {
  assert.equal(
    classifyFirebaseEnvironmentSetupError({
      code: 'permission-denied',
      message: 'Missing or insufficient permissions.',
    }),
    null
  );

  const authNotEnabled = classifyFirebaseEnvironmentSetupError({
    code: 'auth/configuration-not-found',
    message: 'Firebase: Error (auth/configuration-not-found).',
  });
  assert.ok(authNotEnabled);
  assert.ok(authNotEnabled.messageBn.includes('Firebase Authentication'));

  const dbMissing = classifyFirebaseEnvironmentSetupError({
    code: 'not-found',
    message: '404 The database (default) does not exist for project shromik-sathi',
  });
  assert.ok(dbMissing);
  assert.ok(dbMissing.messageBn.includes('Cloud Firestore'));
});

test('production first-run admin store starts empty with only primary super admin', () => {
  const prodStore = buildEmptyProductionAdminStore('2026-12-15');
  assert.equal(prodStore.users.length, 0);
  assert.equal(prodStore.tickets.length, 0);
  assert.equal(prodStore.announcements.length, 0);
  assert.equal(prodStore.errors.length, 0);
  assert.equal(prodStore.auditLogs.length, 0);
  assert.equal(prodStore.backups.length, 0);
  assert.equal(prodStore.roles.length, 1);
  assert.equal(prodStore.roles[0].email, 'sadikulislam45974@gmail.com');
  assert.equal(prodStore.roles[0].role, 'super_admin');
});
