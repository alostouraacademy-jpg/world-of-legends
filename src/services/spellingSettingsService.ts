import {
  doc,
  onSnapshot,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import type { SpellingAccessSettings } from '../types/academy';
import { getFirebaseDb } from './firebaseClient';

export const SPELLING_SETTINGS_COLLECTION = 'academySettings';
export const SPELLING_SETTINGS_DOC_ID = 'spelling';
export const MAX_SPELLING_DAYS = 10;

export const DEFAULT_SPELLING_ACCESS_SETTINGS: SpellingAccessSettings = {
  maxOpenDay: 0,
  openedDays: [],
  updatedAt: null,
  updatedByName: null,
};

export function normalizeSpellingMaxOpenDay(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) {
    return 0;
  }
  if (raw < 0) return 0;
  if (raw > MAX_SPELLING_DAYS) return MAX_SPELLING_DAYS;
  return raw;
}

export function buildSpellingOpenedDays(maxOpenDay: number): number[] {
  const safeMax = normalizeSpellingMaxOpenDay(maxOpenDay);
  return Array.from({ length: safeMax }, (_, i) => i + 1);
}

export function normalizeSpellingAccessSettings(
  raw: Record<string, unknown> | undefined | null
): SpellingAccessSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SPELLING_ACCESS_SETTINGS, openedDays: [] };
  }
  const maxOpenDay = normalizeSpellingMaxOpenDay(raw.maxOpenDay);
  return {
    maxOpenDay,
    openedDays: buildSpellingOpenedDays(maxOpenDay),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    updatedByName:
      typeof raw.updatedByName === 'string' ? raw.updatedByName : null,
  };
}

export function isSpellingDayOpen(
  day: number,
  settings: SpellingAccessSettings | undefined | null
): boolean {
  if (!Number.isInteger(day) || day < 1 || day > MAX_SPELLING_DAYS) {
    return false;
  }
  const maxOpenDay = normalizeSpellingMaxOpenDay(settings?.maxOpenDay);
  return day <= maxOpenDay;
}

export type SpellingSettingsErrorCode =
  | 'permission-denied'
  | 'unavailable'
  | 'config-error'
  | 'unknown';

export interface SpellingSettingsSyncError {
  code: SpellingSettingsErrorCode;
  message: string;
}

export function classifySpellingSettingsError(
  err: unknown
): SpellingSettingsSyncError {
  const rawCode =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';

  if (rawCode === 'permission-denied') {
    return {
      code: 'permission-denied',
      message:
        'تعذر قراءة حالة فتح أيام التهجي بسبب نقص الصلاحيات (permission-denied). يرجى المحاولة مجددًا أو مراجعة المشرفة.',
    };
  }

  if (rawCode === 'unavailable') {
    return {
      code: 'unavailable',
      message:
        'تعذر الاتصال بقاعدة البيانات لتحميل حالة فتح أيام التهجي (unavailable). تحققي من الإنترنت وأعيدي المحاولة.',
    };
  }

  return {
    code: 'unknown',
    message:
      'تعذر تحميل حالة فتح أيام التهجي من السحابة بسبب خطأ في الاتصال. يرجى إعادة المحاولة.',
  };
}

export interface SpellingSettingsServiceDeps {
  getDb?: () => Firestore;
  doc?: typeof doc;
  onSnapshot?: typeof onSnapshot;
}

export function createSpellingSettingsService(
  deps: SpellingSettingsServiceDeps = {}
) {
  const resolveDb = deps.getDb ?? getFirebaseDb;
  const doDoc = deps.doc ?? doc;
  const doOnSnapshot = deps.onSnapshot ?? onSnapshot;

  return {
    subscribeToSpellingAccessSettings(params: {
      onData: (settings: SpellingAccessSettings) => void;
      onError?: (message: string, error?: SpellingSettingsSyncError) => void;
    }): Unsubscribe {
      const { onData, onError } = params;
      let db: Firestore;
      try {
        db = resolveDb();
      } catch {
        onData({ ...DEFAULT_SPELLING_ACCESS_SETTINGS, openedDays: [] });
        if (onError) {
          const configErr: SpellingSettingsSyncError = {
            code: 'config-error',
            message:
              'تعذر تهيئة الاتصال لقراءة حالة فتح أيام التهجي. يرجى إعادة المحاولة.',
          };
          onError(configErr.message, configErr);
        }
        return () => undefined;
      }

      const settingsRef = doDoc(
        db,
        SPELLING_SETTINGS_COLLECTION,
        SPELLING_SETTINGS_DOC_ID
      );

      return doOnSnapshot(
        settingsRef,
        (snap) => {
          if (!snap.exists()) {
            onData({ ...DEFAULT_SPELLING_ACCESS_SETTINGS, openedDays: [] });
            return;
          }
          onData(
            normalizeSpellingAccessSettings(
              snap.data() as Record<string, unknown>
            )
          );
        },
        (err) => {
          if (onError) {
            const classified = classifySpellingSettingsError(err);
            onError(classified.message, classified);
          }
        }
      );
    },
  };
}

export const spellingSettingsService = createSpellingSettingsService();
