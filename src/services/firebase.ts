import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type Auth,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

export function isFirebaseConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

function getFirebaseAuth(): Auth {
  if (!isFirebaseConfigured()) {
    throw new Error(
      'Google Sign-In is not configured yet. Add VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID to .env.'
    );
  }
  if (!cachedApp) {
    cachedApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
    // Explicitly persist Firebase session in localStorage so long PWA sessions never drop
    setPersistence(cachedAuth, browserLocalPersistence).catch(() => {
      // Ignore persistence errors in restricted private browsing modes
    });
  }
  return cachedAuth;
}

const POPUP_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
  'auth/web-storage-unsupported',
]);

/**
 * Triggers Google Sign-In using signInWithPopup, with graceful fallback to
 * signInWithRedirect for mobile / in-app browsers that block popups.
 *
 * Returns `{ idToken }` when completed via popup, or `{ redirected: true }`
 * when control is handed off to the redirect flow.
 */
export async function signInWithGoogle(): Promise<
  { idToken: string; redirected?: false } | { idToken: null; redirected: true }
> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    const result = await signInWithPopup(auth, provider);
    const idToken = await result.user.getIdToken();
    return { idToken };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (POPUP_FALLBACK_CODES.has(code)) {
      await signInWithRedirect(auth, provider);
      return { idToken: null, redirected: true };
    }
    throw err;
  }
}

/**
 * Completes a pending Google signInWithRedirect flow on app boot (if any).
 */
export async function completeGoogleRedirectIfPending(): Promise<string | null> {
  if (!isFirebaseConfigured()) return null;
  try {
    const auth = getFirebaseAuth();
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    return await result.user.getIdToken();
  } catch {
    return null;
  }
}

/**
 * Returns a fresh Firebase ID token for the currently signed-in user (if any).
 * Pass `forceRefresh = true` after a 401 to rotate expired tokens silently.
 */
export async function getFreshFirebaseIdToken(forceRefresh = false): Promise<string | null> {
  if (!isFirebaseConfigured()) return null;
  try {
    const auth = getFirebaseAuth();
    const user = auth.currentUser;
    if (!user) return null;
    return await user.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

/**
 * Returns true if Firebase Auth currently has a signed-in user in memory.
 */
export function hasFirebaseCurrentUser(): boolean {
  if (!isFirebaseConfigured()) return false;
  try {
    return Boolean(getFirebaseAuth().currentUser);
  } catch {
    return false;
  }
}

/**
 * Signs out of Firebase Auth safely when the user explicitly clicks Sign Out.
 */
export async function signOutFirebase(): Promise<void> {
  if (!isFirebaseConfigured()) return;
  try {
    const auth = getFirebaseAuth();
    await signOut(auth);
  } catch {
    // Ignore Firebase sign-out errors
  }
}
