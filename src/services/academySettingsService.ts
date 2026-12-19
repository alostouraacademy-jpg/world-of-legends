import {
  doc,
  onSnapshot,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { getFirebaseDb } from './firebaseClient';

export const ACADEMY_SETTINGS_COLLECTION = 'academySettings';
export const ACADEMY_SETTINGS_DOC_ID = 'academy';
export const MAX_ACADEMY_DAYS = 10;

export interface AcademyAccessSettings {
  openedDays: number[];
  updatedAt: string | null;
  updatedByName: string | null;
}

export const DEFAULT_ACADEMY_ACCESS_SETTINGS: AcademyAccessSettings = {
  openedDays: [],
  updatedAt: null,
  updatedByName: null,
};

export function normalizeAcademyOpenedDays(raw: unknown): number[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const valid = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= MAX_ACADEMY_DAYS) {
      valid.add(item);
    }
  }
  return Array.from(valid).sort((a, b) => a - b);
}

export function normalizeAcademyAccessSettings(
  raw: Record<string, unknown> | undefined | null
): AcademyAccessSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ACADEMY_ACCESS_SETTINGS, openedDays: [] };
  }
  return {
    openedDays: normalizeAcademyOpenedDays(raw.openedDays),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    updatedByName:
      typeof raw.updatedByName === 'string' ? raw.updatedByName : null,
  };
}

export function isAcademyDayOpen(
  day: number,
  settings: AcademyAccessSettings | undefined | null
): boolean {
  if (!Number.isInteger(day) || day < 1 || day > MAX_ACADEMY_DAYS) {
    return false;
  }
  const opened = settings?.openedDays ?? [];
  return opened.includes(day);
}

export type AcademySettingsErrorCode =
  | 'permission-denied'
  | 'unavailable'
  | 'config-error'
  | 'unknown';

export interface AcademySettingsSyncError {
  code: AcademySettingsErrorCode;
  message: string;
}

export function classifyAcademySettingsError(
  err: unknown
): AcademySettingsSyncError {
  const rawCode =
    err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string }).code
      : '';

  if (rawCode === 'permission-denied') {
    return {
      code: 'permission-denied',
      message:
        'تعذر قراءة حالة فتح الأيام المركزية بسبب نقص الصلاحيات (permission-denied). يرجى المحاولة مجددًا.',
    };
  }

  if (rawCode === 'unavailable') {
    return {
      code: 'unavailable',
      message:
        'تعذر الاتصال بقاعدة البيانات لتحميل حالة فتح الأيام المركزية (unavailable). تحققي من الإنترنت وأعيدي المحاولة.',
    };
  }

  return {
    code: 'unknown',
    message:
      'تعذر تحميل حالة فتح الأيام المركزية من السحابة بسبب خطأ في الاتصال. يرجى إعادة المحاولة.',
  };
}

export interface AcademySettingsServiceDeps {
  getDb?: () => Firestore;
  doc?: typeof doc;
  onSnapshot?: typeof onSnapshot;
}

export function createAcademySettingsService(
  deps: AcademySettingsServiceDeps = {}
) {
  const resolveDb = deps.getDb ?? getFirebaseDb;
  const doDoc = deps.doc ?? doc;
  const doOnSnapshot = deps.onSnapshot ?? onSnapshot;

  return {
    subscribeToAcademyAccessSettings(params: {
      onData: (settings: AcademyAccessSettings) => void;
      onError?: (message: string, error?: AcademySettingsSyncError) => void;
    }): Unsubscribe {
      const { onData, onError } = params;
      let db: Firestore;
      try {
        db = resolveDb();
      } catch {
        onData({ ...DEFAULT_ACADEMY_ACCESS_SETTINGS, openedDays: [] });
        if (onError) {
          const configErr: AcademySettingsSyncError = {
            code: 'config-error',
            message:
              'تعذر تهيئة الاتصال لقراءة حالة فتح الأيام المركزية. يرجى إعادة المحاولة.',
          };
          onError(configErr.message, configErr);
        }
        return () => undefined;
      }

      const settingsRef = doDoc(
        db,
        ACADEMY_SETTINGS_COLLECTION,
        ACADEMY_SETTINGS_DOC_ID
      );

      return doOnSnapshot(
        settingsRef,
        (snap) => {
          if (!snap.exists()) {
            onData({ ...DEFAULT_ACADEMY_ACCESS_SETTINGS, openedDays: [] });
            return;
          }
          onData(
            normalizeAcademyAccessSettings(
              snap.data() as Record<string, unknown>
            )
          );
        },
        (err) => {
          if (onError) {
            const classified = classifyAcademySettingsError(err);
            onError(classified.message, classified);
          }
        }
      );
    },
  };
}

export const academySettingsService = createAcademySettingsService();
