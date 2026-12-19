import type { Firestore } from 'firebase-admin/firestore';
import { AuthGuardError } from './authGuard';

export const ACADEMY_SETTINGS_COLLECTION = 'academySettings';
export const ACADEMY_SETTINGS_DOC_ID = 'academy';
export const MAX_ACADEMY_DAYS = 10;

export interface AcademySettings {
  openedDays: number[];
  updatedAt: string | null;
  updatedByUid: string | null;
  updatedByStaffId: string | null;
  updatedByName: string | null;
}

export const DEFAULT_ACADEMY_SETTINGS: AcademySettings = {
  openedDays: [],
  updatedAt: null,
  updatedByUid: null,
  updatedByStaffId: null,
  updatedByName: null,
};

export function normalizeOpenedDays(raw: unknown): number[] {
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

export function normalizeAcademySettings(
  raw: Record<string, unknown> | undefined | null
): AcademySettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ACADEMY_SETTINGS, openedDays: [] };
  }
  return {
    openedDays: normalizeOpenedDays(raw.openedDays),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : null,
    updatedByStaffId:
      typeof raw.updatedByStaffId === 'string' ? raw.updatedByStaffId : null,
    updatedByName:
      typeof raw.updatedByName === 'string' ? raw.updatedByName : null,
  };
}

export async function getAcademySettings(
  db: Firestore
): Promise<AcademySettings> {
  const docRef = db
    .collection(ACADEMY_SETTINGS_COLLECTION)
    .doc(ACADEMY_SETTINGS_DOC_ID);
  const snap = await docRef.get();
  if (!snap.exists) {
    return { ...DEFAULT_ACADEMY_SETTINGS, openedDays: [] };
  }
  return normalizeAcademySettings(snap.data());
}

/**
 * Authoritative server-side migration & initialization helper:
 * Safely migrates legacy academySettings/spelling maxOpenDay/openedDays into academySettings/academy
 * within an atomic Firestore transaction without overwriting an existing academy document,
 * without losing opened days, and without mutating the legacy document.
 */
export async function migrateLegacySpellingToAcademy(
  db: Firestore
): Promise<AcademySettings> {
  const academyRef = db
    .collection(ACADEMY_SETTINGS_COLLECTION)
    .doc(ACADEMY_SETTINGS_DOC_ID);
  const spellingRef = db
    .collection(ACADEMY_SETTINGS_COLLECTION)
    .doc('spelling');

  return db.runTransaction(async (tx) => {
    // Transaction rule: all reads must precede any writes
    const [academySnap, spellingSnap] = await Promise.all([
      tx.get(academyRef),
      tx.get(spellingRef),
    ]);

    // 1. Existing central document: preserve authoritative settings untouched
    if (academySnap.exists) {
      return normalizeAcademySettings(academySnap.data());
    }

    let initialOpenedDays: number[] = [];
    let updatedAt: string | null = null;
    let updatedByName: string | null = null;
    let updatedByUid: string | null = null;
    let updatedByStaffId: string | null = null;

    if (spellingSnap.exists) {
      const spellingData = spellingSnap.data() as Record<string, unknown>;

      // 2. Primary: if openedDays is an array (even if empty []), strictly honor it after normalization
      if (Array.isArray(spellingData.openedDays)) {
        initialOpenedDays = normalizeOpenedDays(spellingData.openedDays);
      }
      // 3. Corrupted / invalid type: if openedDays exists but is not an array, do NOT fall back to maxOpenDay
      else if (
        spellingData.openedDays !== undefined &&
        spellingData.openedDays !== null
      ) {
        initialOpenedDays = [];
      }
      // 4. Fallback only: openedDays is completely absent, evaluate maxOpenDay
      else {
        const rawMax = spellingData.maxOpenDay;
        if (
          typeof rawMax === 'number' &&
          Number.isInteger(rawMax) &&
          rawMax > 0
        ) {
          const clampedMax = Math.min(MAX_ACADEMY_DAYS, rawMax);
          initialOpenedDays = Array.from({ length: clampedMax }, (_, i) => i + 1);
        }
      }

      updatedAt =
        typeof spellingData.updatedAt === 'string' ? spellingData.updatedAt : null;
      updatedByName =
        typeof spellingData.updatedByName === 'string'
          ? spellingData.updatedByName
          : null;
      updatedByUid =
        typeof spellingData.updatedByUid === 'string'
          ? spellingData.updatedByUid
          : null;
      updatedByStaffId =
        typeof spellingData.updatedByStaffId === 'string'
          ? spellingData.updatedByStaffId
          : null;
    }

    const newSettings: AcademySettings = {
      openedDays: initialOpenedDays,
      updatedAt: updatedAt ?? new Date().toISOString(),
      updatedByUid,
      updatedByStaffId,
      updatedByName,
    };

    // Atomic write inside transaction — spellingRef is never mutated or deleted
    tx.set(academyRef, newSettings);
    return newSettings;
  });
}

/**
 * Authoritative server-side guard for any academy day operation.
 * Rejects any day not explicitly opened in academySettings/academy.
 */
export async function assertAcademyDayOpen(
  db: Firestore,
  day: number
): Promise<AcademySettings> {
  if (!Number.isInteger(day) || day < 1 || day > MAX_ACADEMY_DAYS) {
    throw new AuthGuardError(400, 'رقم اليوم يجب أن يكون عددًا صحيحًا بين 1 و10.');
  }

  const settings = await migrateLegacySpellingToAcademy(db);
  if (!settings.openedDays.includes(day)) {
    throw new AuthGuardError(
      403,
      `اليوم ${day} من الأكاديمية مغلق حاليًا ولم تعتمده المشرفة بعد.`
    );
  }
  return settings;
}
