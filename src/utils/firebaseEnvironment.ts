export type FirebaseEnvironmentName = 'production' | 'test';

export interface FirebaseEnvironmentConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
  firestoreDatabaseId?: string;
  oAuthClientId?: string;
  recaptchaSiteKey?: string;
}

export interface SelectedFirebaseEnvironment {
  env: FirebaseEnvironmentName;
  hostname: string;
  isProduction: boolean;
  isTest: boolean;
  config: FirebaseEnvironmentConfig;
  firestoreDatabaseId?: string;
}

export const PRODUCTION_HOSTNAMES = [
  'shromik-sathi.web.app',
  'shromik-sathi.firebaseapp.com',
] as const;

const PRODUCTION_HOSTNAME_SET = new Set<string>(PRODUCTION_HOSTNAMES);

export const PRODUCTION_FIREBASE_CONFIG: FirebaseEnvironmentConfig = {
  apiKey: 'AIzaSyB0Hg2DPaT82h4h4DxpH3zA5DbxXWhGK14',
  authDomain: 'shromik-sathi.firebaseapp.com',
  projectId: 'shromik-sathi',
  storageBucket: 'shromik-sathi.firebasestorage.app',
  messagingSenderId: '613045483721',
  appId: '1:613045483721:web:075b6fff6b70fe8916f518',
  measurementId: 'G-XML6B2PFNH',
};

export const TEST_MODE_BANNER_TEXT_BN = 'টেস্ট মোড — আসল ব্যবহারকারী নয়';
export const TEST_TITLE_PREFIX = '[TEST] ';

export function normalizeHostname(hostname?: string | null): string {
  if (typeof hostname !== 'string') return '';
  let clean = hostname.trim().toLowerCase();
  if (!clean) return '';
  // Strip port if someone passes host header (e.g. localhost:3000)
  const colonIdx = clean.indexOf(':');
  if (colonIdx !== -1) {
    clean = clean.slice(0, colonIdx);
  }
  // Strip trailing FQDN dots
  while (clean.endsWith('.')) {
    clean = clean.slice(0, -1);
  }
  return clean;
}

export function getRuntimeHostname(): string {
  if (typeof window === 'undefined' || !window.location) return '';
  return normalizeHostname(window.location.hostname);
}

/**
 * Fail-safe hostname guard:
 * - Only exact hostnames "shromik-sathi.web.app" or "shromik-sathi.firebaseapp.com" resolve to PRODUCTION.
 * - Every other hostname (test site, AI Studio preview, localhost, unknown, empty, lookalike) resolves to TEST.
 */
export function resolveFirebaseEnvironmentName(hostname?: string | null): FirebaseEnvironmentName {
  const normalized =
    hostname !== undefined ? normalizeHostname(hostname) : getRuntimeHostname();
  if (PRODUCTION_HOSTNAME_SET.has(normalized)) {
    return 'production';
  }
  return 'test';
}

export function isProductionHostname(hostname?: string | null): boolean {
  return resolveFirebaseEnvironmentName(hostname) === 'production';
}

export function isTestHostname(hostname?: string | null): boolean {
  return resolveFirebaseEnvironmentName(hostname) === 'test';
}

export function selectFirebaseEnvironment(
  hostname: string | null | undefined,
  testConfig: FirebaseEnvironmentConfig
): SelectedFirebaseEnvironment {
  const normalized =
    hostname !== undefined ? normalizeHostname(hostname) : getRuntimeHostname();
  const env = resolveFirebaseEnvironmentName(normalized);
  const isProduction = env === 'production';

  if (isProduction) {
    // Production MUST use its own config and its (default) Firestore database (undefined databaseId).
    const prodConfig: FirebaseEnvironmentConfig = { ...PRODUCTION_FIREBASE_CONFIG };
    return {
      env: 'production',
      hostname: normalized,
      isProduction: true,
      isTest: false,
      config: prodConfig,
      firestoreDatabaseId: undefined,
    };
  }

  const testDbId =
    typeof testConfig.firestoreDatabaseId === 'string' && testConfig.firestoreDatabaseId.trim()
      ? testConfig.firestoreDatabaseId.trim()
      : undefined;

  return {
    env: 'test',
    hostname: normalized,
    isProduction: false,
    isTest: true,
    config: { ...testConfig },
    firestoreDatabaseId: testDbId,
  };
}

export function formatEnvironmentDocumentTitle(
  baseTitle: string,
  env: FirebaseEnvironmentName
): string {
  const cleanBase = baseTitle.startsWith(TEST_TITLE_PREFIX)
    ? baseTitle.slice(TEST_TITLE_PREFIX.length)
    : baseTitle;
  return env === 'test' ? `${TEST_TITLE_PREFIX}${cleanBase}` : cleanBase;
}

export interface FirebaseEnvironmentSetupError {
  code: string;
  messageBn: string;
  messageEn: string;
}

/**
 * Classifies unrecoverable environment setup errors (e.g. Firestore or Auth not yet enabled
 * on the selected Firebase project) so the app displays a clean Bangla banner instead of
 * crashing to a blank screen or falling back to TEST.
 */
export function classifyFirebaseEnvironmentSetupError(
  err: unknown
): FirebaseEnvironmentSetupError | null {
  const rawCode = String((err as { code?: unknown })?.code || '').trim().toLowerCase();
  const rawMsg = String((err as { message?: unknown })?.message || '').trim().toLowerCase();

  if (
    rawCode === 'permission-denied' ||
    rawMsg.includes('missing or insufficient permissions')
  ) {
    // Permission denied means Firestore IS enabled and security rules are actively running.
    return null;
  }

  if (
    rawCode === 'auth/configuration-not-found' ||
    rawMsg.includes('configuration_not_found') ||
    rawMsg.includes('configuration-not-found')
  ) {
    return {
      code: rawCode || 'auth/configuration-not-found',
      messageBn:
        'এই প্রোজেক্টের Firebase Authentication এখনো সক্রিয় করা হয়নি। Firebase Console থেকে Authentication (Google / Email-Password) চালু করুন।',
      messageEn:
        'Firebase Authentication is not enabled for this project yet. Enable Authentication in Firebase Console.',
    };
  }

  if (
    rawCode === 'auth/project-not-found' ||
    rawCode === 'auth/invalid-api-key' ||
    rawMsg.includes('api-key-not-valid')
  ) {
    return {
      code: rawCode || 'auth/invalid-api-key',
      messageBn:
        'ফায়ারবেস প্রোজেক্ট কনফিগারেশন সঠিক নয় বা প্রোজেক্টটি খুঁজে পাওয়া যায়নি। অনুগ্রহ করে প্রোজেক্ট সেটিংস যাচাই করুন।',
      messageEn:
        'Firebase project configuration is invalid or the project was not found. Please verify project settings.',
    };
  }

  if (
    rawMsg.includes('database (default) does not exist') ||
    rawMsg.includes('does not exist for project') ||
    rawMsg.includes('cloud firestore api has not been used') ||
    rawMsg.includes('firestore.googleapis.com') ||
    (rawCode === 'not-found' && rawMsg.includes('database')) ||
    (rawCode === 'failed-precondition' && rawMsg.includes('database'))
  ) {
    return {
      code: rawCode || 'firestore/database-not-enabled',
      messageBn:
        'এই প্রোজেক্টের Cloud Firestore ডাটাবেস এখনো তৈরি বা সক্রিয় করা হয়নি। Firebase Console থেকে (default) Firestore ডাটাবেস চালু করুন।',
      messageEn:
        'Cloud Firestore (default) database is not enabled for this project yet. Enable Firestore in Firebase Console.',
    };
  }

  return null;
}
