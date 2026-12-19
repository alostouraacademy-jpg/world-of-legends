import assert from 'node:assert/strict';
import test from 'node:test';
import type { Firestore } from 'firebase-admin/firestore';
import { AuthGuardError } from '../netlify/functions/_shared/authGuard.ts';
import {
  assertAcademyDayOpen,
  getAcademySettings,
  migrateLegacySpellingToAcademy,
  normalizeOpenedDays,
} from '../netlify/functions/_shared/academyAccess.ts';
import {
  classifyAcademySettingsError,
  createAcademySettingsService,
  DEFAULT_ACADEMY_ACCESS_SETTINGS,
  isAcademyDayOpen,
  normalizeAcademyAccessSettings,
  type AcademyAccessSettings,
} from '../src/services/academySettingsService.ts';

type DocMap = Map<string, Record<string, unknown>>;

function createMockDb(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store: DocMap = new Map();
  for (const [k, v] of Object.entries(initialDocs)) {
    store.set(k, structuredClone(v));
  }

  let autoId = 0;
  let txQueue: Promise<void> = Promise.resolve();

  const makeDocRef = (docPath: string) => ({
    path: docPath,
    id: docPath.split('/').pop() || `auto_${++autoId}`,
    async get() {
      const data = store.get(docPath);
      return {
        exists: data !== undefined,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
    async set(data: Record<string, unknown>) {
      store.set(docPath, structuredClone(data));
    },
  });

  const db = {
    collection(colName: string) {
      return {
        doc(docId?: string) {
          const finalId = docId ?? `auto_${++autoId}`;
          return makeDocRef(`${colName}/${finalId}`);
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (ref: { path: string }) => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
        set: (ref: { path: string }, data: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> {
      const run = async () => {
        const stagedSets: { path: string; data: Record<string, unknown> }[] = [];
        const tx = {
          async get(ref: { path: string }) {
            const data = store.get(ref.path);
            return {
              exists: data !== undefined,
              data: () => (data ? structuredClone(data) : undefined),
            };
          },
          set(ref: { path: string }, data: Record<string, unknown>) {
            stagedSets.push({ path: ref.path, data: structuredClone(data) });
          },
        };

        const result = await fn(tx);

        for (const item of stagedSets) {
          store.set(item.path, item.data);
        }
        return result;
      };

      const next = txQueue.then(run, run);
      txQueue = next.then(
        () => undefined,
        () => undefined
      );
      return next;
    },
  };

  return {
    db: db as unknown as Firestore,
    store,
  };
}

test('1. Existing central document (academySettings/academy) is preserved as-is without overwrite', async () => {
  const existingAcademy = {
    openedDays: [1, 5],
    updatedAt: '2026-12-18T01:00:00.000Z',
    updatedByName: 'مشرفة مركزية أصلية',
    updatedByStaffId: 'staff_orig',
    updatedByUid: 'uid_orig',
  };

  const { db, store } = createMockDb({
    'academySettings/academy': existingAcademy,
    'academySettings/spelling': {
      maxOpenDay: 4,
      openedDays: [1, 2, 3, 4],
      updatedByName: 'أ. رقية',
    },
  });

  const result = await migrateLegacySpellingToAcademy(db);

  assert.deepEqual(result.openedDays, [1, 5]);
  assert.equal(result.updatedByName, 'مشرفة مركزية أصلية');

  const inStore = store.get('academySettings/academy');
  assert.deepEqual(inStore?.openedDays, [1, 5]);
  assert.equal(inStore?.updatedByName, 'مشرفة مركزية أصلية');
});

test('2. maxOpenDay: 3 with openedDays: [] -> strictly honors empty array [] (does not re-open days via maxOpenDay)', async () => {
  const { db, store } = createMockDb({
    'academySettings/spelling': {
      maxOpenDay: 3,
      openedDays: [],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
  });

  const result = await migrateLegacySpellingToAcademy(db);

  assert.deepEqual(result.openedDays, []);
  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, []);
  assert.equal(stored?.updatedByName, 'أ. رقية أحمد');
});

test('3. maxOpenDay: 3 with openedDays: [1, 3] -> honors exact openedDays and keeps Day 2 closed', async () => {
  const { db, store } = createMockDb({
    'academySettings/spelling': {
      maxOpenDay: 3,
      openedDays: [1, 3],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
  });

  const result = await migrateLegacySpellingToAcademy(db);

  assert.deepEqual(result.openedDays, [1, 3]);
  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, [1, 3]);
});

test('4. Absence of openedDays field with maxOpenDay: 2 -> safely falls back to [1, 2]', async () => {
  const { db, store } = createMockDb({
    'academySettings/spelling': {
      maxOpenDay: 2,
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'مشرفة التهجي',
    },
  });

  const result = await migrateLegacySpellingToAcademy(db);

  assert.deepEqual(result.openedDays, [1, 2]);
  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, [1, 2]);
});

test('5. openedDays is present but is not an array (corrupted string/object) -> fails safe to [] without using maxOpenDay', async () => {
  const { db, store } = createMockDb({
    'academySettings/spelling': {
      maxOpenDay: 5,
      openedDays: 'corrupted_string' as unknown as number[],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'فحص التلف',
    },
  });

  const result = await migrateLegacySpellingToAcademy(db);

  // Must fail-safe to closed [] instead of opening days 1..5
  assert.deepEqual(result.openedDays, []);
  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, []);
});

test('6. Mixed openedDays array [1, "two", 3, 15, -1, 3] -> normalized to [1, 3]', async () => {
  const { db, store } = createMockDb({
    'academySettings/spelling': {
      maxOpenDay: 0,
      openedDays: [1, 'two' as never, 3, 15, -1, 3],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'فحص التنقية',
    },
  });

  const result = await migrateLegacySpellingToAcademy(db);

  assert.deepEqual(result.openedDays, [1, 3]);
  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, [1, 3]);
});

test('7. Absence of both documents -> creates central closed setting []', async () => {
  const { db, store } = createMockDb({});

  const result = await migrateLegacySpellingToAcademy(db);

  assert.deepEqual(result.openedDays, []);
  assert.equal(store.has('academySettings/academy'), true);
  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, []);
});

test('8. Concurrent migration requests -> serialized atomically, neither overwrites existing central settings', async () => {
  const { db, store } = createMockDb({
    'academySettings/spelling': {
      openedDays: [1, 2],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'أ. رقية',
    },
  });

  // Execute two concurrent migration requests simultaneously
  const [res1, res2] = await Promise.all([
    migrateLegacySpellingToAcademy(db),
    migrateLegacySpellingToAcademy(db),
  ]);

  assert.deepEqual(res1.openedDays, [1, 2]);
  assert.deepEqual(res2.openedDays, [1, 2]);
  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, [1, 2]);

  // Now simulate concurrent modification: supervisor opens Day 3
  store.set('academySettings/academy', {
    openedDays: [1, 2, 3],
    updatedAt: '2026-12-18T01:00:00.000Z',
    updatedByName: 'المشرفة العامة',
  });

  // A subsequent migration request must NOT revert to [1, 2]
  const res3 = await migrateLegacySpellingToAcademy(db);
  assert.deepEqual(res3.openedDays, [1, 2, 3]);
  assert.equal(res3.updatedByName, 'المشرفة العامة');
});

test('9. Legacy spelling document (academySettings/spelling) is NOT modified or deleted after migration', async () => {
  const originalSpelling = {
    maxOpenDay: 3,
    openedDays: [1, 2, 3],
    updatedAt: '2026-12-18T00:00:00.000Z',
    updatedByName: 'أ. رقية أحمد',
    updatedByUid: 'uid_spelling',
    updatedByStaffId: 'staff_spelling',
  };

  const { db, store } = createMockDb({
    'academySettings/spelling': originalSpelling,
  });

  await migrateLegacySpellingToAcademy(db);

  const spellingAfter = store.get('academySettings/spelling');
  assert.deepEqual(spellingAfter, originalSpelling);
  assert.equal(store.has('academySettings/spelling'), true);
});

test('10. assertAcademyDayOpen allows opened days and rejects closed or out-of-range days (403 / 400)', async () => {
  const { db } = createMockDb({
    'academySettings/academy': {
      openedDays: [1, 2],
      updatedAt: '2026-12-18T00:00:00.000Z',
    },
  });

  const s1 = await assertAcademyDayOpen(db, 1);
  assert.deepEqual(s1.openedDays, [1, 2]);
  const s2 = await assertAcademyDayOpen(db, 2);
  assert.deepEqual(s2.openedDays, [1, 2]);

  await assert.rejects(
    () => assertAcademyDayOpen(db, 3),
    (err: unknown) => {
      assert.ok(err instanceof AuthGuardError);
      assert.equal(err.status, 403);
      return true;
    }
  );

  await assert.rejects(
    () => assertAcademyDayOpen(db, 0),
    (err: unknown) => {
      assert.ok(err instanceof AuthGuardError);
      assert.equal(err.status, 400);
      return true;
    }
  );

  await assert.rejects(
    () => assertAcademyDayOpen(db, 11),
    (err: unknown) => {
      assert.ok(err instanceof AuthGuardError);
      assert.equal(err.status, 400);
      return true;
    }
  );
});

test('11. normalizeOpenedDays filters out-of-range, non-integer, and duplicate day numbers correctly', () => {
  const normalized = normalizeOpenedDays([3, 1, 1, 10, 0, 11, '2' as never, 2.5]);
  assert.deepEqual(normalized, [1, 3, 10]);
  assert.deepEqual(normalizeOpenedDays([]), []);
  assert.deepEqual(normalizeOpenedDays(null), []);
});

test('12. academySettingsService and error classification work correctly for client bindings', () => {
  const classifiedPerm = classifyAcademySettingsError({ code: 'permission-denied' });
  assert.equal(classifiedPerm.code, 'permission-denied');
  assert.ok(classifiedPerm.message.includes('permission-denied'));

  const classifiedUnavail = classifyAcademySettingsError({ code: 'unavailable' });
  assert.equal(classifiedUnavail.code, 'unavailable');

  const settingsSvc = createAcademySettingsService({
    getDb: (() => ({}) as unknown) as never,
    doc: ((_db: unknown, col: string, id: string) => ({ path: `${col}/${id}` })) as never,
    onSnapshot: ((_ref: unknown, onNext: (snap: unknown) => void) => {
      onNext({
        exists: () => true,
        data: () => ({ openedDays: [1, 4, 5], updatedAt: '2026-12-18T00:00:00.000Z', updatedByName: 'مشرفة الأكاديمية' }),
      });
      return () => undefined;
    }) as never,
  });

  const events: AcademyAccessSettings[] = [];
  settingsSvc.subscribeToAcademyAccessSettings({
    onData: (s) => events.push(s),
  });

  assert.equal(events.length, 1);
  assert.deepEqual(events[0].openedDays, [1, 4, 5]);
  assert.equal(events[0].updatedByName, 'مشرفة الأكاديمية');
  assert.equal(isAcademyDayOpen(4, DEFAULT_ACADEMY_ACCESS_SETTINGS), false);
  assert.equal(isAcademyDayOpen(4, events[0]), true);
});
