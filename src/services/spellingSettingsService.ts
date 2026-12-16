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
      onError?: (message: string) => void;
    }): Unsubscribe {
      const { onData, onError } = params;
      let db: Firestore;
      try {
        db = resolveDb();
      } catch {
        onData({ ...DEFAULT_SPELLING_ACCESS_SETTINGS, openedDays: [] });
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
        () => {
          if (onError) {
            onError('تعذر مزامنة حالة أيام التهجي المفتوحة من السحابة.');
          }
        }
      );
    },
  };
}

export const spellingSettingsService = createSpellingSettingsService();
