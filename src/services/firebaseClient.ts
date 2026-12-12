import {
  getApp,
  getApps,
  initializeApp,
  type FirebaseApp,
  type FirebaseOptions,
} from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  type Auth,
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from 'firebase/firestore';

export interface FirebaseClientConfigStatus {
  configured: boolean;
  emulatorMode: boolean;
  missingKeys: string[];
  projectId: string | null;
}

export class FirebaseClientConfigError extends Error {
  public readonly code = 'FIREBASE_CLIENT_NOT_CONFIGURED';
  public readonly missingKeys: string[];

  constructor(message: string, missingKeys: string[] = []) {
    super(message);
    this.name = 'FirebaseClientConfigError';
    this.missingKeys = missingKeys;
  }
}

export class FirebaseClientAuthError extends Error {
  public readonly code: 'UNAUTHENTICATED' | 'TOKEN_FAILED';

  constructor(
    code: 'UNAUTHENTICATED' | 'TOKEN_FAILED',
    message: string
  ) {
    super(message);
    this.name = 'FirebaseClientAuthError';
    this.code = code;
  }
}

interface EnvLike {
  VITE_FIREBASE_API_KEY?: string;
  VITE_FIREBASE_AUTH_DOMAIN?: string;
  VITE_FIREBASE_PROJECT_ID?: string;
  VITE_FIREBASE_APP_ID?: string;
  VITE_USE_FIREBASE_EMULATORS?: string;
}

const REQUIRED_CLIENT_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

const PLACEHOLDER_REGEX = /^(MY_|YOUR_|CHANGE_ME|REPLACE_|PLACEHOLDER|EXAMPLE)/i;
const DEFAULT_EMULATOR_PROJECT_ID = 'demo-world-of-legends';
const DEFAULT_AUTH_EMULATOR_URL = 'http://127.0.0.1:9099';
const DEFAULT_FIRESTORE_EMULATOR_HOST = '127.0.0.1';
const DEFAULT_FIRESTORE_EMULATOR_PORT = 8080;

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let authEmulatorConnected = false;
let firestoreEmulatorConnected = false;

function readClientEnv(): EnvLike {
  const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
  if (metaEnv && typeof metaEnv === 'object') {
    return {
      VITE_FIREBASE_API_KEY:
        typeof metaEnv.VITE_FIREBASE_API_KEY === 'string'
          ? metaEnv.VITE_FIREBASE_API_KEY
          : undefined,
      VITE_FIREBASE_AUTH_DOMAIN:
        typeof metaEnv.VITE_FIREBASE_AUTH_DOMAIN === 'string'
          ? metaEnv.VITE_FIREBASE_AUTH_DOMAIN
          : undefined,
      VITE_FIREBASE_PROJECT_ID:
        typeof metaEnv.VITE_FIREBASE_PROJECT_ID === 'string'
          ? metaEnv.VITE_FIREBASE_PROJECT_ID
          : undefined,
      VITE_FIREBASE_APP_ID:
        typeof metaEnv.VITE_FIREBASE_APP_ID === 'string'
          ? metaEnv.VITE_FIREBASE_APP_ID
          : undefined,
      VITE_USE_FIREBASE_EMULATORS:
        typeof metaEnv.VITE_USE_FIREBASE_EMULATORS === 'string'
          ? metaEnv.VITE_USE_FIREBASE_EMULATORS
          : undefined,
    };
  }
  return {};
}

function cleanEnvValue(raw: string | undefined): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (!trimmed || PLACEHOLDER_REGEX.test(trimmed)) {
    return '';
  }
  return trimmed;
}

function isLocalBrowserHost(): boolean {
  if (typeof window === 'undefined' || !window.location) {
    return true;
  }
  const host = window.location.hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

export function isFirebaseEmulatorEnabled(): boolean {
  const env = readClientEnv();
  return (
    cleanEnvValue(env.VITE_USE_FIREBASE_EMULATORS).toLowerCase() === 'true' &&
    isLocalBrowserHost()
  );
}

export function getFirebaseClientConfigStatus(): FirebaseClientConfigStatus {
  const env = readClientEnv();
  const emulatorMode = isFirebaseEmulatorEnabled();

  const values: Record<(typeof REQUIRED_CLIENT_ENV_KEYS)[number], string> = {
    VITE_FIREBASE_API_KEY: cleanEnvValue(env.VITE_FIREBASE_API_KEY),
    VITE_FIREBASE_AUTH_DOMAIN: cleanEnvValue(env.VITE_FIREBASE_AUTH_DOMAIN),
    VITE_FIREBASE_PROJECT_ID: cleanEnvValue(env.VITE_FIREBASE_PROJECT_ID),
    VITE_FIREBASE_APP_ID: cleanEnvValue(env.VITE_FIREBASE_APP_ID),
  };

  const missingKeys = REQUIRED_CLIENT_ENV_KEYS.filter((key) => !values[key]);

  if (emulatorMode) {
    return {
      configured: true,
      emulatorMode: true,
      missingKeys: [],
      projectId: values.VITE_FIREBASE_PROJECT_ID || DEFAULT_EMULATOR_PROJECT_ID,
    };
  }

  return {
    configured: missingKeys.length === 0,
    emulatorMode: false,
    missingKeys: [...missingKeys],
    projectId: values.VITE_FIREBASE_PROJECT_ID || null,
  };
}

export function isFirebaseClientConfigured(): boolean {
  return getFirebaseClientConfigStatus().configured;
}

function resolveFirebaseOptions(): FirebaseOptions {
  const env = readClientEnv();
  const status = getFirebaseClientConfigStatus();

  if (status.emulatorMode) {
    return {
      apiKey: cleanEnvValue(env.VITE_FIREBASE_API_KEY) || 'demo-api-key',
      authDomain:
        cleanEnvValue(env.VITE_FIREBASE_AUTH_DOMAIN) || 'localhost',
      projectId:
        cleanEnvValue(env.VITE_FIREBASE_PROJECT_ID) ||
        DEFAULT_EMULATOR_PROJECT_ID,
      appId:
        cleanEnvValue(env.VITE_FIREBASE_APP_ID) ||
        '1:000000000000:web:demo_world_of_legends',
    };
  }

  if (!status.configured) {
    throw new FirebaseClientConfigError(
      `إعدادات Firebase للواجهة غير مكتملة. المتغيرات المطلوبة: ${status.missingKeys.join(', ')}.`,
      status.missingKeys
    );
  }

  return {
    apiKey: cleanEnvValue(env.VITE_FIREBASE_API_KEY),
    authDomain: cleanEnvValue(env.VITE_FIREBASE_AUTH_DOMAIN),
    projectId: cleanEnvValue(env.VITE_FIREBASE_PROJECT_ID),
    appId: cleanEnvValue(env.VITE_FIREBASE_APP_ID),
  };
}

/**
 * Returns the singleton Firebase App instance without duplicate initialization.
 */
export function getFirebaseApp(): FirebaseApp {
  if (cachedApp) {
    return cachedApp;
  }

  if (getApps().length > 0) {
    cachedApp = getApp();
    return cachedApp;
  }

  const options = resolveFirebaseOptions();
  cachedApp = initializeApp(options);
  return cachedApp;
}

/**
 * Returns the singleton Firebase Auth instance and attaches the local emulator
 * once when VITE_USE_FIREBASE_EMULATORS="true" on localhost.
 */
export function getFirebaseAuth(): Auth {
  if (cachedAuth) {
    return cachedAuth;
  }

  const app = getFirebaseApp();
  const auth = getAuth(app);

  if (isFirebaseEmulatorEnabled() && !authEmulatorConnected) {
    if (!auth.emulatorConfig) {
      connectAuthEmulator(auth, DEFAULT_AUTH_EMULATOR_URL, {
        disableWarnings: true,
      });
    }
    authEmulatorConnected = true;
  }

  cachedAuth = auth;
  return cachedAuth;
}

/**
 * Returns the singleton Cloud Firestore instance and attaches the local emulator
 * once when VITE_USE_FIREBASE_EMULATORS="true" on localhost.
 */
export function getFirebaseDb(): Firestore {
  if (cachedDb) {
    return cachedDb;
  }

  const app = getFirebaseApp();
  const db = getFirestore(app);

  if (isFirebaseEmulatorEnabled() && !firestoreEmulatorConnected) {
    connectFirestoreEmulator(
      db,
      DEFAULT_FIRESTORE_EMULATOR_HOST,
      DEFAULT_FIRESTORE_EMULATOR_PORT
    );
    firestoreEmulatorConnected = true;
  }

  cachedDb = db;
  return cachedDb;
}

/**
 * Extracts a valid Firebase ID Token for the currently signed-in user.
 */
export async function getCurrentIdToken(forceRefresh = false): Promise<string> {
  const auth = getFirebaseAuth();
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new FirebaseClientAuthError(
      'UNAUTHENTICATED',
      'لا توجد جلسة مستخدم مسجلة حاليًا. يرجى تسجيل الدخول أولًا.'
    );
  }

  try {
    const token = await currentUser.getIdToken(forceRefresh);
    if (!token || !token.trim()) {
      throw new FirebaseClientAuthError(
        'TOKEN_FAILED',
        'تعذر استخراج رمز التحقق للمستخدم الحالي.'
      );
    }
    return token.trim();
  } catch (err) {
    if (err instanceof FirebaseClientAuthError) {
      throw err;
    }
    throw new FirebaseClientAuthError(
      'TOKEN_FAILED',
      'انتهت صلاحية الجلسة أو تعذر تحديث رمز التحقق.'
    );
  }
}

/**
 * Clears cached module instances in isolated unit tests only.
 */
export function __resetFirebaseClientCacheForTests(): void {
  cachedApp = null;
  cachedAuth = null;
  cachedDb = null;
  authEmulatorConnected = false;
  firestoreEmulatorConnected = false;
}
