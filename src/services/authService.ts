import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { FIREBASE_PROJECT_ID, getFirebaseAuth } from '../lib/firebase';

const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

interface CachedOAuthToken {
  accessToken: string;
  expiresAtMs: number;
}

let cachedDriveToken: CachedOAuthToken | null = null;

export class AuthSetupError extends Error {
  readonly code: string;
  readonly consoleUrl: string;

  constructor(message: string, code: string, consoleUrl: string) {
    super(message);
    this.name = 'AuthSetupError';
    this.code = code;
    this.consoleUrl = consoleUrl;
  }
}

export function subscribeToAuth(
  callback: (user: User | null) => void,
): () => void {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedDriveToken = null;
    }
    callback(user);
  });
}

function mapAuthError(err: unknown): Error {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  const providersUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;
  const settingsUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`;

  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return new AuthSetupError(
      'Google Sign-In is not enabled yet in your Firebase project. Open Firebase Console -> Authentication -> Sign-in method, enable Google, and try again.',
      code,
      providersUrl,
    );
  }
  if (code === 'auth/unauthorized-domain') {
    return new AuthSetupError(
      `This domain (${typeof window !== 'undefined' ? window.location.hostname : 'current host'}) is not in your Firebase Authorized Domains list. Add it under Authentication -> Settings -> Authorized domains.`,
      code,
      settingsUrl,
    );
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('Google Sign-In window was closed before completing.');
  }
  return err instanceof Error ? err : new Error('Google Sign-In failed.');
}

export async function signInWithGoogle(): Promise<User> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (err) {
    throw mapAuthError(err);
  }
}

export async function signOutUser(): Promise<void> {
  cachedDriveToken = null;
  const auth = getFirebaseAuth();
  await signOut(auth);
}

/**
 * Requests incremental OAuth access with the non-sensitive `drive.file` scope
 * so ScholarAgent can create and update only the Google Docs it publishes.
 */
export async function requestGoogleDriveFileToken(
  forceRefresh = false,
): Promise<string> {
  if (
    !forceRefresh &&
    cachedDriveToken &&
    cachedDriveToken.expiresAtMs > Date.now()
  ) {
    return cachedDriveToken.accessToken;
  }

  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.addScope(DRIVE_FILE_SCOPE);
  provider.setCustomParameters({
    include_granted_scopes: 'true',
    prompt: 'consent',
  });

  try {
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    const token = credential?.accessToken;
    if (!token) {
      throw new Error(
        'Google did not return a Drive access token. Please allow Google Drive file creation permission and retry.',
      );
    }
    cachedDriveToken = {
      accessToken: token,
      expiresAtMs: Date.now() + 50 * 60 * 1000, // 50 minutes
    };
    return token;
  } catch (err) {
    throw mapAuthError(err);
  }
}

export function clearCachedDriveToken(): void {
  cachedDriveToken = null;
}
