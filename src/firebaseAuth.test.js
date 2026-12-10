import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const firebaseMocks = vi.hoisted(() => {
  const firebaseApp = { name: 'goal-xi' };
  const auth = { name: 'goal-xi-auth' };
  const googleProvider = { providerId: 'google.com' };
  return {
    firebaseApp,
    auth,
    googleProvider,
    getApp: vi.fn(() => firebaseApp),
    getApps: vi.fn(() => []),
    initializeApp: vi.fn(() => firebaseApp),
    getAuth: vi.fn(() => auth),
    GoogleAuthProvider: vi.fn(function GoogleAuthProvider() {
      return googleProvider;
    }),
    onAuthStateChanged: vi.fn(),
    createUserWithEmailAndPassword: vi.fn(),
    updateProfile: vi.fn(),
    signInWithEmailAndPassword: vi.fn(),
    signInWithPopup: vi.fn(),
    signOut: vi.fn(),
  };
});

vi.mock('firebase/app', () => ({
  getApp: firebaseMocks.getApp,
  getApps: firebaseMocks.getApps,
  initializeApp: firebaseMocks.initializeApp,
}));

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: firebaseMocks.createUserWithEmailAndPassword,
  getAuth: firebaseMocks.getAuth,
  GoogleAuthProvider: firebaseMocks.GoogleAuthProvider,
  onAuthStateChanged: firebaseMocks.onAuthStateChanged,
  signInWithEmailAndPassword: firebaseMocks.signInWithEmailAndPassword,
  signInWithPopup: firebaseMocks.signInWithPopup,
  signOut: firebaseMocks.signOut,
  updateProfile: firebaseMocks.updateProfile,
}));

function configureFirebase() {
  vi.stubEnv('VITE_FIREBASE_API_KEY', 'test-api-key');
  vi.stubEnv('VITE_FIREBASE_AUTH_DOMAIN', 'goal-xi.example.com');
  vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'goal-xi-test');
  vi.stubEnv('VITE_FIREBASE_APP_ID', 'test-app-id');
}

function clearFirebaseConfig() {
  for (const key of [
    'VITE_FIREBASE_API_KEY',
    'VITE_FIREBASE_AUTH_DOMAIN',
    'VITE_FIREBASE_PROJECT_ID',
    'VITE_FIREBASE_APP_ID',
    'VITE_FIREBASE_STORAGE_BUCKET',
    'VITE_FIREBASE_MESSAGING_SENDER_ID',
  ]) {
    vi.stubEnv(key, '');
  }
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
  firebaseMocks.getApps.mockReturnValue([]);
  clearFirebaseConfig();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('Firebase authentication service', () => {
  it('handles missing Firebase configuration without pretending to authenticate', async () => {
    const service = await import('./firebaseAuth');
    const onUser = vi.fn();

    expect(service.firebaseConfigured).toBe(false);
    const unsubscribe = service.subscribeToAuth(onUser);
    expect(unsubscribe).toBeTypeOf('function');
    expect(onUser).toHaveBeenCalledWith(null);
    expect(() => unsubscribe()).not.toThrow();
    await expect(service.createAccount({ displayName: 'Amina', email: 'amina@example.com', password: 'securepass123' }))
      .rejects.toThrow('Firebase is not configured');
    expect(() => service.signInWithGoogle()).toThrow('Firebase is not configured');
    expect(() => service.signOutUser()).toThrow('Firebase is not configured');
  });

  it('creates email accounts, updates their profile, and supports all sign-in methods', async () => {
    configureFirebase();
    const user = { uid: 'user-1' };
    const unsubscribe = vi.fn();
    firebaseMocks.createUserWithEmailAndPassword.mockResolvedValue({ user });
    firebaseMocks.updateProfile.mockResolvedValue();
    firebaseMocks.onAuthStateChanged.mockReturnValue(unsubscribe);
    firebaseMocks.signInWithEmailAndPassword.mockResolvedValue({ user });
    firebaseMocks.signInWithPopup.mockResolvedValue({ user });
    firebaseMocks.signOut.mockResolvedValue();
    const service = await import('./firebaseAuth');
    const onUser = vi.fn();

    expect(service.firebaseConfigured).toBe(true);
    expect(firebaseMocks.initializeApp).toHaveBeenCalledTimes(1);
    expect(firebaseMocks.getAuth).toHaveBeenCalledWith(firebaseMocks.firebaseApp);
    expect(service.subscribeToAuth(onUser)).toBe(unsubscribe);
    expect(firebaseMocks.onAuthStateChanged).toHaveBeenCalledWith(firebaseMocks.auth, onUser);

    await expect(service.createAccount({
      displayName: ' Amina Rahman ',
      email: ' amina@example.com ',
      password: 'securepass123',
    })).resolves.toBe(user);
    expect(firebaseMocks.createUserWithEmailAndPassword).toHaveBeenCalledWith(
      firebaseMocks.auth,
      'amina@example.com',
      'securepass123',
    );
    expect(firebaseMocks.updateProfile).toHaveBeenCalledWith(user, { displayName: 'Amina Rahman' });

    await expect(service.signInWithEmail({ email: ' amina@example.com ', password: 'securepass123' }))
      .resolves.toEqual({ user });
    expect(firebaseMocks.signInWithEmailAndPassword).toHaveBeenCalledWith(
      firebaseMocks.auth,
      'amina@example.com',
      'securepass123',
    );
    await expect(service.signInWithGoogle()).resolves.toEqual({ user });
    expect(firebaseMocks.signInWithPopup).toHaveBeenCalledWith(firebaseMocks.auth, firebaseMocks.googleProvider);
    await expect(service.signOutUser()).resolves.toBeUndefined();
    expect(firebaseMocks.signOut).toHaveBeenCalledWith(firebaseMocks.auth);
  });

  it('reuses an existing Firebase app instead of initializing another one', async () => {
    configureFirebase();
    firebaseMocks.getApps.mockReturnValue([firebaseMocks.firebaseApp]);

    await import('./firebaseAuth');

    expect(firebaseMocks.getApp).toHaveBeenCalledTimes(1);
    expect(firebaseMocks.initializeApp).not.toHaveBeenCalled();
  });

  it('retries transient network failures during account creation and profile setup', async () => {
    configureFirebase();
    const user = { uid: 'user-2' };
    const networkError = Object.assign(new Error('Network unavailable'), { code: 'auth/network-request-failed' });
    const internalError = Object.assign(new Error('Temporary service error'), { code: 'auth/internal-error' });
    firebaseMocks.createUserWithEmailAndPassword
      .mockRejectedValueOnce(networkError)
      .mockResolvedValueOnce({ user });
    firebaseMocks.updateProfile
      .mockRejectedValueOnce(internalError)
      .mockResolvedValueOnce();
    const service = await import('./firebaseAuth');
    vi.useFakeTimers();

    const creation = service.createAccount({
      displayName: 'Amina Rahman',
      email: 'amina@example.com',
      password: 'securepass123',
    });
    await vi.advanceTimersByTimeAsync(1000);

    await expect(creation).resolves.toBe(user);
    expect(firebaseMocks.createUserWithEmailAndPassword).toHaveBeenCalledTimes(2);
    expect(firebaseMocks.updateProfile).toHaveBeenCalledTimes(2);
  });

  it('retries transient failures during email sign-in', async () => {
    configureFirebase();
    const user = { uid: 'user-3' };
    const networkError = Object.assign(new Error('Network unavailable'), { code: 'auth/network-request-failed' });
    firebaseMocks.signInWithEmailAndPassword
      .mockRejectedValueOnce(networkError)
      .mockResolvedValueOnce({ user });
    const service = await import('./firebaseAuth');
    vi.useFakeTimers();

    const signIn = service.signInWithEmail({ email: 'amina@example.com', password: 'securepass123' });
    await vi.advanceTimersByTimeAsync(500);

    await expect(signIn).resolves.toEqual({ user });
    expect(firebaseMocks.signInWithEmailAndPassword).toHaveBeenCalledTimes(2);
  });

  it('does not retry credential or malformed errors', async () => {
    configureFirebase();
    const invalidCredentials = Object.assign(new Error('Invalid credentials'), { code: 'auth/invalid-credential' });
    firebaseMocks.signInWithEmailAndPassword
      .mockRejectedValueOnce(invalidCredentials)
      .mockRejectedValueOnce(null);
    const service = await import('./firebaseAuth');

    await expect(service.signInWithEmail({ email: 'amina@example.com', password: 'wrong-password' }))
      .rejects.toBe(invalidCredentials);
    await expect(service.signInWithEmail({ email: 'amina@example.com', password: 'wrong-password' }))
      .rejects.toBeNull();
    expect(firebaseMocks.signInWithEmailAndPassword).toHaveBeenCalledTimes(2);
  });

  it('stops retrying after two transient retries', async () => {
    configureFirebase();
    const networkError = Object.assign(new Error('Network unavailable'), { code: 'auth/network-request-failed' });
    firebaseMocks.signInWithEmailAndPassword.mockRejectedValue(networkError);
    const service = await import('./firebaseAuth');
    vi.useFakeTimers();

    const signIn = service.signInWithEmail({ email: 'amina@example.com', password: 'securepass123' });
    const rejection = expect(signIn).rejects.toBe(networkError);
    await vi.advanceTimersByTimeAsync(1500);

    await rejection;
    expect(firebaseMocks.signInWithEmailAndPassword).toHaveBeenCalledTimes(3);
  });
});
