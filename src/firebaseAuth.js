import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
};

export const firebaseConfigured = Boolean(
  firebaseConfig.apiKey
  && firebaseConfig.authDomain
  && firebaseConfig.projectId
  && firebaseConfig.appId,
);

const firebaseApp = firebaseConfigured
  ? getApps().length ? getApp() : initializeApp(firebaseConfig)
  : null;
const auth = firebaseApp ? getAuth(firebaseApp) : null;
const googleProvider = new GoogleAuthProvider();
const RETRYABLE_AUTH_CODES = new Set(['auth/network-request-failed', 'auth/internal-error']);
const MAX_AUTH_RETRIES = 2;
const RETRY_BASE_DELAY_MS = 500;

function requireAuth() {
  if (!auth) {
    throw new Error('Firebase is not configured. Add the required VITE_FIREBASE values to .env.local.');
  }
  return auth;
}

async function retryTransientAuthCall(operation) {
  for (let retry = 0; ; retry += 1) {
    try {
      return await operation();
    } catch (error) {
      if (retry >= MAX_AUTH_RETRIES || !RETRYABLE_AUTH_CODES.has(error?.code)) throw error;
      await new Promise(resolve => setTimeout(resolve, RETRY_BASE_DELAY_MS * 2 ** retry));
    }
  }
}

export function subscribeToAuth(callback) {
  if (!auth) {
    callback(null);
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}

export async function createAccount({ displayName, email, password }) {
  const firebaseAuth = requireAuth();
  const credential = await retryTransientAuthCall(() => createUserWithEmailAndPassword(firebaseAuth, email.trim(), password));
  await retryTransientAuthCall(() => updateProfile(credential.user, { displayName: displayName.trim() }));
  return credential.user;
}

export function signInWithEmail({ email, password }) {
  const firebaseAuth = requireAuth();
  return retryTransientAuthCall(() => signInWithEmailAndPassword(firebaseAuth, email.trim(), password));
}

export function signInWithGoogle() {
  return signInWithPopup(requireAuth(), googleProvider);
}

export function signOutUser() {
  return signOut(requireAuth());
}
