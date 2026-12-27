import { initializeApp, type FirebaseApp } from 'firebase/app';
import { FacebookAuthProvider, getAuth, GoogleAuthProvider, type Auth } from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentSingleTabManager,
  type Firestore,
  type FirestoreSettings,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { getAnalytics, isSupported as isAnalyticsSupported, type Analytics } from 'firebase/analytics';
import testFirebaseConfig from '../firebase-applet-config.json';
import {
  classifyFirebaseEnvironmentSetupError,
  selectFirebaseEnvironment,
  type FirebaseEnvironmentSetupError,
} from './utils/firebaseEnvironment';

export const activeFirebaseEnv = selectFirebaseEnvironment(undefined, testFirebaseConfig);
export const isProductionEnvironment = activeFirebaseEnv.isProduction;
export const isTestEnvironment = activeFirebaseEnv.isTest;

let currentSetupError: FirebaseEnvironmentSetupError | null = null;
const setupErrorListeners = new Set<(err: FirebaseEnvironmentSetupError | null) => void>();

export function getFirebaseSetupError(): FirebaseEnvironmentSetupError | null {
  return currentSetupError;
}

export function subscribeFirebaseSetupError(
  listener: (err: FirebaseEnvironmentSetupError | null) => void
): () => void {
  setupErrorListeners.add(listener);
  return () => {
    setupErrorListeners.delete(listener);
  };
}

export function reportFirebaseSetupError(err: unknown): FirebaseEnvironmentSetupError | null {
  const classified =
    err && typeof err === 'object' && 'messageBn' in err && 'messageEn' in err
      ? (err as FirebaseEnvironmentSetupError)
      : classifyFirebaseEnvironmentSetupError(err);
  if (!classified) return null;
  currentSetupError = classified;
  for (const listener of setupErrorListeners) {
    try {
      listener(classified);
    } catch {
      // Ignore subscriber errors
    }
  }
  return classified;
}

let appInstance: FirebaseApp | null = null;
try {
  appInstance = initializeApp(activeFirebaseEnv.config);
} catch (error) {
  currentSetupError = classifyFirebaseEnvironmentSetupError(error) || {
    code: 'firebase/init-failed',
    messageBn:
      'ফায়ারবেস চালু করা যায়নি। অনুগ্রহ করে প্রোজেক্ট কনফিগারেশন পরীক্ষা করুন।',
    messageEn: 'Failed to initialize Firebase. Please check your project configuration.',
  };
}

export const firebaseApp = appInstance as FirebaseApp;
const dbId = activeFirebaseEnv.firestoreDatabaseId;

/**
 * Purges legacy Firestore multi-tab WebStorageSharedClientState keys from localStorage
 * (`firestore_mutations_*`, `firestore_clients_*`, etc.) that previously caused
 * QuotaExceededError + Firestore b815 assertion failures in the 5MB localStorage budget.
 */
function purgeLegacyFirestoreWebStorageKeys() {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (
        k &&
        (k.startsWith('firestore_mutations_') ||
          k.startsWith('firestore_clients_') ||
          k.startsWith('firestore_online_state_') ||
          k.startsWith('firestore_sequence_number_'))
      ) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore storage enumeration issues in restricted environments
  }
}

function initPersistentFirestore(targetApp: FirebaseApp | null): Firestore {
  if (!targetApp) {
    return {} as Firestore;
  }
  purgeLegacyFirestoreWebStorageKeys();
  const isBrowser = typeof window !== 'undefined';

  // Auto-detect long-polling so modern browsers use fast HTTP/2 fetch streams when available
  // while still falling back automatically behind restrictive proxies or mobile gateways.
  const transportSettings: Partial<FirestoreSettings> = {
    ignoreUndefinedProperties: true,
    ...(isBrowser
      ? {
          experimentalAutoDetectLongPolling: true,
        }
      : {}),
  };

  try {
    // Use IndexedDB-backed single-tab persistence so pending mutations live in
    // IndexedDB instead of 5MB localStorage (eliminating WebStorage QuotaExceededError).
    const settings = {
      ...transportSettings,
      localCache: persistentLocalCache({
        tabManager: persistentSingleTabManager({ forceOwnership: true }),
      }),
    };
    return dbId ? initializeFirestore(targetApp, settings, dbId) : initializeFirestore(targetApp, settings);
  } catch {
    try {
      const fallbackSettings = {
        ...transportSettings,
        localCache: memoryLocalCache(),
      };
      return dbId
        ? initializeFirestore(targetApp, fallbackSettings, dbId)
        : initializeFirestore(targetApp, fallbackSettings);
    } catch {
      return dbId ? getFirestore(targetApp, dbId) : getFirestore(targetApp);
    }
  }
}

function initAuthSafe(targetApp: FirebaseApp | null): Auth {
  if (!targetApp) return {} as Auth;
  try {
    return getAuth(targetApp);
  } catch (error) {
    reportFirebaseSetupError(error);
    return {} as Auth;
  }
}

function initStorageSafe(targetApp: FirebaseApp | null): FirebaseStorage {
  if (!targetApp) return {} as FirebaseStorage;
  try {
    return getStorage(targetApp);
  } catch {
    return {} as FirebaseStorage;
  }
}

export const db: Firestore = initPersistentFirestore(appInstance);
export const auth: Auth = initAuthSafe(appInstance);
export const storage: FirebaseStorage = initStorageSafe(appInstance);
export const googleProvider = new GoogleAuthProvider();
export const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope('email');

let analyticsPromise: Promise<Analytics | null> | null = null;
export function initFirebaseAnalytics(): Promise<Analytics | null> {
  if (analyticsPromise) return analyticsPromise;
  if (
    typeof window === 'undefined' ||
    !appInstance ||
    !activeFirebaseEnv.config.measurementId
  ) {
    analyticsPromise = Promise.resolve(null);
    return analyticsPromise;
  }
  analyticsPromise = isAnalyticsSupported()
    .then((supported) => (supported && appInstance ? getAnalytics(appInstance) : null))
    .catch(() => null);
  return analyticsPromise;
}

if (typeof window !== 'undefined' && activeFirebaseEnv.config.measurementId) {
  void initFirebaseAnalytics();
}

// Keep Firestore network state synchronized with actual browser online/offline transitions
// without resetting healthy streams on routine tab visibility changes.
if (typeof window !== 'undefined' && appInstance) {
  let isNetworkDisabled = false;

  const goOffline = () => {
    if (isNetworkDisabled) return;
    isNetworkDisabled = true;
    void disableNetwork(db).catch(() => {});
  };

  const goOnline = () => {
    if (!isNetworkDisabled) return;
    isNetworkDisabled = false;
    void enableNetwork(db).catch(() => {});
  };

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    goOffline();
  }
  window.addEventListener('offline', goOffline);
  window.addEventListener('online', goOnline);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (!appInstance) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    const setupErr = reportFirebaseSetupError(error);
    if (setupErr) {
      console.error('Firebase setup required:', setupErr.code, setupErr.messageEn);
      return;
    }
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
