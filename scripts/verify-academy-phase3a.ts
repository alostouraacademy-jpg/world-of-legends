import assert from 'node:assert/strict';
import test from 'node:test';
import type { Firestore } from 'firebase-admin/firestore';
import { createSupervisorAcademyDaysHandler } from '../netlify/functions/supervisor-academy-days.ts';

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

function createTestHarness(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const baseUsers: Record<string, Record<string, unknown>> = {
    'users/sup_uid': {
      active: true,
      role: 'supervisor',
      staffId: 'sup_staff',
      name: 'المشرفة العامة',
      claimsVersion: 1,
    },
    'users/teacher_uid': {
      active: true,
      role: 'teacher',
      staffId: 'teacher_staff',
      name: 'معلمة الفصل',
      claimsVersion: 1,
    },
    'users/student_uid': {
      active: true,
      role: 'student',
      studentId: '1001',
      classroomId: 'honey',
      claimsVersion: 1,
    },
    'academySettings/spelling': {
      maxOpenDay: 1,
      openedDays: [1],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
    ...initialDocs,
  };

  const { db, store } = createMockDb(baseUsers);

  const handler = createSupervisorAcademyDaysHandler({
    verifyBearerToken: async (req: Request) => {
      const auth = req.headers.get('authorization') || '';
      if (auth.includes('supervisor_token')) {
        return {
          uid: 'sup_uid',
          role: 'supervisor',
          staffId: 'sup_staff',
          claimsVersion: 1,
        } as never;
      }
      if (auth.includes('teacher_token')) {
        return {
          uid: 'teacher_uid',
          role: 'teacher',
          staffId: 'teacher_staff',
          claimsVersion: 1,
        } as never;
      }
      if (auth.includes('student_token')) {
        return {
          uid: 'student_uid',
          role: 'student',
          studentId: '1001',
          classroomId: 'honey',
        } as never;
      }
      throw new Error('Unauthorized');
    },
    getAdminDb: () => db,
    nowIso: () => '2026-12-18T10:00:00.000Z',
  });

  const sendPost = (token: string, body: unknown) =>
    handler(
      new Request('https://example.test/api/supervisor-academy-days', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      })
    );

  const sendGet = (token: string) =>
    handler(
      new Request('https://example.test/api/supervisor-academy-days', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
    );

  return { handler, db, store, sendPost, sendGet };
}

test('1. Supervisor can open day 1 -> openedDays becomes [1]', async () => {
  const { sendPost, store } = createTestHarness({
    'academySettings/academy': {
      openedDays: [],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'المشرفة',
    },
  });

  const res = await sendPost('supervisor_token', { action: 'open_day', day: 1 });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { success: boolean; openedDays: number[] };
  assert.equal(data.success, true);
  assert.deepEqual(data.openedDays, [1]);

  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, [1]);
});

test('2. Supervisor can close an opened day -> day is removed from openedDays', async () => {
  const { sendPost, store } = createTestHarness({
    'academySettings/academy': {
      openedDays: [1],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'المشرفة',
    },
  });

  const res = await sendPost('supervisor_token', { action: 'close_day', day: 1 });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { success: boolean; openedDays: number[] };
  assert.equal(data.success, true);
  assert.deepEqual(data.openedDays, []);

  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, []);
});

test('3. Opening day 3 cumulatively opens days 1, 2, and 3 -> [1, 2, 3]', async () => {
  const { sendPost, store } = createTestHarness({
    'academySettings/academy': {
      openedDays: [],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'المشرفة',
    },
  });

  const res = await sendPost('supervisor_token', { action: 'open_day', day: 3 });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { success: boolean; openedDays: number[] };
  assert.deepEqual(data.openedDays, [1, 2, 3]);

  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, [1, 2, 3]);
});

test('4. Closing day 2 from [1, 2, 3] leaves days 1 and 3 open -> [1, 3]', async () => {
  const { sendPost, store } = createTestHarness({
    'academySettings/academy': {
      openedDays: [1, 2, 3],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'المشرفة',
    },
  });

  const res = await sendPost('supervisor_token', { action: 'close_day', day: 2 });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { success: boolean; openedDays: number[] };
  assert.deepEqual(data.openedDays, [1, 3]);

  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, [1, 3]);
});

test('5. Closing day 1 from [1, 3] leaves day 3 open -> [3]', async () => {
  const { sendPost, store } = createTestHarness({
    'academySettings/academy': {
      openedDays: [1, 3],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'المشرفة',
    },
  });

  const res = await sendPost('supervisor_token', { action: 'close_day', day: 1 });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { success: boolean; openedDays: number[] };
  assert.deepEqual(data.openedDays, [3]);

  const stored = store.get('academySettings/academy');
  assert.deepEqual(stored?.openedDays, [3]);
});

test('6. Teacher is rejected with 403 when attempting to open or close days', async () => {
  const { sendPost } = createTestHarness();

  const resOpen = await sendPost('teacher_token', { action: 'open_day', day: 1 });
  assert.equal(resOpen.status, 403);

  const resClose = await sendPost('teacher_token', { action: 'close_day', day: 1 });
  assert.equal(resClose.status, 403);
});

test('7. Student is rejected with 403 when attempting to open or close days', async () => {
  const { sendPost } = createTestHarness();

  const resOpen = await sendPost('student_token', { action: 'open_day', day: 1 });
  assert.equal(resOpen.status, 403);

  const resClose = await sendPost('student_token', { action: 'close_day', day: 1 });
  assert.equal(resClose.status, 403);
});

test('8. Out of range days (0, 11, non-integers) are rejected with 400', async () => {
  const { sendPost } = createTestHarness();

  const resZero = await sendPost('supervisor_token', { action: 'open_day', day: 0 });
  assert.equal(resZero.status, 400);

  const resEleven = await sendPost('supervisor_token', { action: 'open_day', day: 11 });
  assert.equal(resEleven.status, 400);

  const resDecimal = await sendPost('supervisor_token', { action: 'open_day', day: 2.5 });
  assert.equal(resDecimal.status, 400);
});

test('9. Unauthenticated requests are rejected with 401', async () => {
  const { sendPost } = createTestHarness();

  const res = await sendPost('invalid_token', { action: 'open_day', day: 1 });
  assert.equal(res.status, 401);
});

test('10. Concurrent updates are atomic without lost changes', async () => {
  const { sendPost, store } = createTestHarness({
    'academySettings/academy': {
      openedDays: [1],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'المشرفة',
    },
  });

  // Concurrently open day 3 (which opens 1,2,3) and day 5 (which opens 1..5)
  const [res1, res2] = await Promise.all([
    sendPost('supervisor_token', { action: 'open_day', day: 3 }),
    sendPost('supervisor_token', { action: 'open_day', day: 5 }),
  ]);

  assert.equal(res1.status, 200);
  assert.equal(res2.status, 200);

  const stored = store.get('academySettings/academy');
  // Both days 1..3 and 1..5 were processed atomically, so final result is 1..5
  assert.deepEqual(stored?.openedDays, [1, 2, 3, 4, 5]);
});

test('11. Status read returns confirmed authoritative state', async () => {
  const { sendGet, sendPost } = createTestHarness({
    'academySettings/academy': {
      openedDays: [1, 3],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'المشرفة العامة',
    },
  });

  const getRes = await sendGet('supervisor_token');
  assert.equal(getRes.status, 200);
  const data = (await getRes.json()) as { success: boolean; openedDays: number[] };
  assert.deepEqual(data.openedDays, [1, 3]);

  // Open day 4 -> confirmed state updates
  await sendPost('supervisor_token', { action: 'open_day', day: 4 });

  const getResAfter = await sendGet('supervisor_token');
  const dataAfter = (await getResAfter.json()) as { success: boolean; openedDays: number[] };
  assert.deepEqual(dataAfter.openedDays, [1, 2, 3, 4]);
});

test('12. Legacy spelling document (academySettings/spelling) is NOT modified or deleted during open/close operations', async () => {
  const originalSpelling = {
    maxOpenDay: 1,
    openedDays: [1],
    updatedAt: '2026-12-18T00:00:00.000Z',
    updatedByName: 'أ. رقية أحمد',
  };

  const { sendPost, store } = createTestHarness({
    'academySettings/spelling': originalSpelling,
  });

  await sendPost('supervisor_token', { action: 'open_day', day: 4 });
  await sendPost('supervisor_token', { action: 'close_day', day: 2 });

  const spellingAfter = store.get('academySettings/spelling');
  assert.deepEqual(spellingAfter, originalSpelling);
  assert.equal(store.has('academySettings/spelling'), true);
});
