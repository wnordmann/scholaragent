import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import {
  AgentPlatformBackend,
  getAI,
  GoogleAIBackend,
  type AI,
} from 'firebase/ai';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
  type AppCheck,
} from 'firebase/app-check';
import {
  getRemoteConfig,
  fetchAndActivate,
  getString,
  type RemoteConfig,
} from 'firebase/remote-config';

export const FIREBASE_PROJECT_ID =
  import.meta.env.VITE_FIREBASE_PROJECT_ID || 'college-scholarship-targeted';

export const FIRESTORE_DATABASE_ID =
  import.meta.env.VITE_FIRESTORE_DATABASE_ID || '(default)';

const STORAGE_APPCHECK_KEY = 'scholar_appcheck_site_key';
const STORAGE_APPCHECK_PROVIDER = 'scholar_appcheck_provider';

export type AppCheckProviderType = 'enterprise' | 'v3';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    `${FIREBASE_PROJECT_ID}.firebaseapp.com`,
  projectId: FIREBASE_PROJECT_ID,
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    `${FIREBASE_PROJECT_ID}.firebasestorage.app`,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
);

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;
const aiInstances = new Map<AIBackendKind, AI>();
let appCheckInstance: AppCheck | null = null;
let remoteConfigInstance: RemoteConfig | null = null;
let remoteModelResolved: string | null = null;

export type AIBackendKind = 'google' | 'vertex_us' | 'vertex_global';

export function getSavedAppCheckConfig(): {
  siteKey: string;
  provider: AppCheckProviderType;
  source: 'env' | 'local' | 'none';
} {
  const envKey = (import.meta.env.VITE_RECAPTCHA_SITE_KEY || '').trim();
  if (envKey) {
    return { siteKey: envKey, provider: 'enterprise', source: 'env' };
  }
  if (typeof window !== 'undefined') {
    try {
      const localKey = (
        window.localStorage.getItem(STORAGE_APPCHECK_KEY) || ''
      ).trim();
      const localProvider =
        window.localStorage.getItem(STORAGE_APPCHECK_PROVIDER) === 'v3'
          ? 'v3'
          : 'enterprise';
      if (localKey) {
        return { siteKey: localKey, provider: localProvider, source: 'local' };
      }
    } catch {
      // Ignore storage access restrictions
    }
  }
  return { siteKey: '', provider: 'enterprise', source: 'none' };
}

export function saveLocalAppCheckConfig(
  siteKey: string,
  provider: AppCheckProviderType,
): void {
  if (typeof window === 'undefined') return;
  const trimmed = siteKey.trim();
  if (!trimmed) {
    window.localStorage.removeItem(STORAGE_APPCHECK_KEY);
    window.localStorage.removeItem(STORAGE_APPCHECK_PROVIDER);
  } else {
    window.localStorage.setItem(STORAGE_APPCHECK_KEY, trimmed);
    window.localStorage.setItem(STORAGE_APPCHECK_PROVIDER, provider);
  }
}

export function initOptionalAppCheck(app?: FirebaseApp): AppCheck | null {
  if (appCheckInstance || typeof window === 'undefined') {
    return appCheckInstance;
  }

  const { siteKey, provider } = getSavedAppCheckConfig();
  if (!siteKey) {
    return null;
  }

  try {
    if (window.location.hostname === 'localhost') {
      (
        window as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string }
      ).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
    }
    const targetApp = app ?? getFirebaseApp();
    appCheckInstance = initializeAppCheck(targetApp, {
      provider:
        provider === 'v3'
          ? new ReCaptchaV3Provider(siteKey)
          : new ReCaptchaEnterpriseProvider(siteKey),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // Non-fatal if App Check provider fails to initialize during setup
  }
  return appCheckInstance;
}

export function getFirebaseApp(): FirebaseApp {
  if (!appInstance) {
    const existing = getApps();
    appInstance =
      existing.length > 0 ? existing[0] : initializeApp(firebaseConfig);
    initOptionalAppCheck(appInstance);
  }
  return appInstance;
}

export function getFirebaseAuth(): Auth {
  if (!authInstance) {
    authInstance = getAuth(getFirebaseApp());
  }
  return authInstance;
}

export function getFirebaseDb(): Firestore {
  if (!dbInstance) {
    const app = getFirebaseApp();
    dbInstance =
      FIRESTORE_DATABASE_ID && FIRESTORE_DATABASE_ID !== '(default)'
        ? getFirestore(app, FIRESTORE_DATABASE_ID)
        : getFirestore(app);
  }
  return dbInstance;
}

export function getFirebaseAIByBackend(kind: AIBackendKind = 'google'): AI {
  let instance = aiInstances.get(kind);
  if (!instance) {
    const app = getFirebaseApp();
    initOptionalAppCheck(app);
    const backend =
      kind === 'vertex_us'
        ? new AgentPlatformBackend('us-central1')
        : kind === 'vertex_global'
          ? new AgentPlatformBackend('global')
          : new GoogleAIBackend();
    instance = getAI(app, { backend });
    aiInstances.set(kind, instance);
  }
  return instance;
}

export function getFirebaseAI(): AI {
  return getFirebaseAIByBackend('google');
}

export async function getConfiguredGeminiModel(): Promise<string> {
  if (remoteModelResolved) return remoteModelResolved;
  try {
    if (typeof window === 'undefined') return 'gemini-2.5-flash';
    if (!remoteConfigInstance) {
      remoteConfigInstance = getRemoteConfig(getFirebaseApp());
      remoteConfigInstance.settings.minimumFetchIntervalMillis = 3_600_000;
      remoteConfigInstance.defaultConfig = {
        gemini_model: 'gemini-2.5-flash',
      };
    }
    await fetchAndActivate(remoteConfigInstance);
    const val = getString(remoteConfigInstance, 'gemini_model').trim();
    remoteModelResolved = val || 'gemini-2.5-flash';
  } catch {
    remoteModelResolved = 'gemini-2.5-flash';
  }
  return remoteModelResolved;
}
