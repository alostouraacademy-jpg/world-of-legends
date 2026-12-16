import type { Firestore } from 'firebase-admin/firestore';
import { AuthGuardError } from './authGuard';

export const SPELLING_SETTINGS_COLLECTION = 'academySettings';
export const SPELLING_SETTINGS_DOC_ID = 'spelling';
export const MAX_SPELLING_DAYS = 10;

export interface CentralSpellingSettings {
  maxOpenDay: number;
  openedDays: number[];
  updatedAt: string | null;
  updatedByUid: string | null;
  updatedByStaffId: string | null;
  updatedByName: string | null;
}

export function normalizeMaxOpenDay(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw)) {
    return 0;
  }
  if (raw < 0) return 0;
  if (raw > MAX_SPELLING_DAYS) return MAX_SPELLING_DAYS;
  return raw;
}

export function buildOpenedDaysList(maxOpenDay: number): number[] {
  const safeMax = normalizeMaxOpenDay(maxOpenDay);
  return Array.from({ length: safeMax }, (_, i) => i + 1);
}

export function normalizeCentralSpellingSettings(
  raw: Record<string, unknown> | undefined
): CentralSpellingSettings {
  const maxOpenDay = normalizeMaxOpenDay(raw?.maxOpenDay);
  return {
    maxOpenDay,
    openedDays: buildOpenedDaysList(maxOpenDay),
    updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : null,
    updatedByUid: typeof raw?.updatedByUid === 'string' ? raw.updatedByUid : null,
    updatedByStaffId:
      typeof raw?.updatedByStaffId === 'string' ? raw.updatedByStaffId : null,
    updatedByName:
      typeof raw?.updatedByName === 'string' ? raw.updatedByName : null,
  };
}

export async function getCentralSpellingSettings(
  db: Firestore
): Promise<CentralSpellingSettings> {
  const docRef = db
    .collection(SPELLING_SETTINGS_COLLECTION)
    .doc(SPELLING_SETTINGS_DOC_ID);
  const snap = await docRef.get();
  if (!snap.exists) {
    return normalizeCentralSpellingSettings(undefined);
  }
  return normalizeCentralSpellingSettings(snap.data());
}

/**
 * Authoritative server-side guard for any Spelling submission or recording upload.
 * Rejects any day not explicitly opened by the Supervisor in academySettings/spelling.
 */
export async function assertSpellingDayOpen(
  db: Firestore,
  day: number
): Promise<CentralSpellingSettings> {
  if (!Number.isInteger(day) || day < 1 || day > MAX_SPELLING_DAYS) {
    throw new AuthGuardError(400, 'رقم اليوم يجب أن يكون عددًا صحيحًا بين 1 و10.');
  }

  const settings = await getCentralSpellingSettings(db);
  if (day > settings.maxOpenDay) {
    throw new AuthGuardError(
      403,
      `اليوم ${day} من مادة التهجي مغلق حاليًا ولم تفتحه المشرفة بعد.`
    );
  }
  return settings;
}
