import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Firestore } from 'firebase-admin/firestore';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { AuthGuardError } from '../netlify/functions/_shared/authGuard.ts';
import {
  assertSpellingDayOpen,
  getCentralSpellingSettings,
} from '../netlify/functions/_shared/spellingAccess.ts';
import { createRecordingsUploadHandler } from '../netlify/functions/recordings-upload.ts';
import { createSupervisorSpellingDaysHandler } from '../netlify/functions/supervisor-spelling-days.ts';
import { createTasksSubmitHandler } from '../netlify/functions/tasks-submit.ts';
import { createTasksSubmitManualHandler } from '../netlify/functions/tasks-submit-manual.ts';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import {
  SpellingLessonView,
  isSpellingDayUnlocked,
} from '../src/components/SpellingLessonView.tsx';
import { SupervisorDashboard } from '../src/components/SupervisorDashboard.tsx';
import {
  DEFAULT_SPELLING_ACCESS_SETTINGS,
  isSpellingDayOpen,
  normalizeSpellingAccessSettings,
} from '../src/services/spellingSettingsService.ts';
import type {
  ClassroomId,
  DailyTasksMap,
  SpellingAccessSettings,
  StaffAccount,
  StudentRecord,
} from '../src/types/academy.ts';

type DocMap = Map<string, Record<string, unknown>>;

function createMockDb(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store: DocMap = new Map();
  for (const [k, v] of Object.entries(initialDocs)) {
    store.set(k, structuredClone(v));
  }

  let autoId = 0;
  let txQueue = Promise.resolve();
  let failNextTransaction: Error | null = null;

  const makeDocRef = (docPath: string) => ({
    path: docPath,
    id: docPath.split('/').pop() || `doc_${++autoId}`,
    async get() {
      const data = store.get(docPath);
      return {
        exists: data !== undefined,
        data: () => (data ? structuredClone(data) : undefined),
      };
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
    async runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
      const run = async () => {
        if (failNextTransaction) {
          const err = failNextTransaction;
          failNextTransaction = null;
          throw err;
        }
        const stagedSets: { path: string; data: Record<string, unknown>; merge?: boolean }[] = [];
        const stagedUpdates: { path: string; data: Record<string, unknown> }[] = [];

        const tx = {
          async get(ref: { path: string }) {
            const data = store.get(ref.path);
            return {
              exists: data !== undefined,
              data: () => (data ? structuredClone(data) : undefined),
            };
          },
          set(
            ref: { path: string },
            data: Record<string, unknown>,
            options?: { merge?: boolean }
          ) {
            stagedSets.push({ path: ref.path, data: structuredClone(data), merge: options?.merge });
          },
          update(ref: { path: string }, data: Record<string, unknown>) {
            stagedUpdates.push({ path: ref.path, data: structuredClone(data) });
          },
        };

        const result = await fn(tx);

        for (const item of stagedSets) {
          if (item.merge && store.has(item.path)) {
            store.set(item.path, {
              ...store.get(item.path)!,
              ...item.data,
            });
          } else {
            store.set(item.path, item.data);
          }
        }
        for (const upd of stagedUpdates) {
          const cur = store.get(upd.path) ?? {};
          store.set(upd.path, { ...cur, ...upd.data });
        }
        return result;
      };

      // Serialize transactions so concurrent Promise.all calls exercise true atomic ordering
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
    setFailNextTransaction(err: Error) {
      failNextTransaction = err;
    },
  };
}

function makeStudent(classroomId: ClassroomId, currentDay = 1): StudentRecord {
  const days: Record<number, DailyTasksMap> = {};
  for (let d = 1; d <= 10; d++) {
    days[d] = {
      english: { status: 'not_started' },
      noor: { status: 'not_started' },
      quran: { status: 'not_started' },
      math: { status: 'not_started' },
      spelling: { status: 'not_started' },
    };
  }
  return {
    id: '1001',
    authUid: 'student_uid_1001',
    name: 'بطل الاختبار',
    classroomId,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 6,
    badges: ['وسام الإنجليزية'],
    currentDay,
    days,
  };
}

function createBaseUsersAndStudents(): Record<string, Record<string, unknown>> {
  return {
    'users/sup_uid_1': {
      role: 'supervisor',
      active: true,
      staffId: 'sup_ruqayyah',
      name: 'أ. رقية أحمد',
      claimsVersion: 1,
    },
    'users/teacher_uid_1': {
      role: 'teacher',
      active: true,
      staffId: 't_honey_quran',
      name: 'معلمة العسل',
      claimsVersion: 1,
      classrooms: ['honey'],
      subjects: ['quran', 'noor'],
    },
    'users/student_uid_1001': {
      role: 'student',
      active: true,
      studentId: '1001',
      classroomId: 'honey',
    },
    'students/1001': {
      id: '1001',
      authUid: 'student_uid_1001',
      name: 'بطل الاختبار',
      classroomId: 'honey',
      stars: 6,
      badges: ['وسام الإنجليزية'],
      currentDay: 10,
      avatar: {
        gender: 'boy',
        outfitColor: '#2563EB',
        hairColor: '#27272A',
        headwearColor: '#F59E0B',
        backpackColor: '#F97316',
      },
    },
  };
}

function tokenFor(role: 'supervisor' | 'teacher' | 'student'): DecodedIdToken {
  if (role === 'supervisor') {
    return {
      uid: 'sup_uid_1',
      role: 'supervisor',
      staffId: 'sup_ruqayyah',
      claimsVersion: 1,
    } as unknown as DecodedIdToken;
  }
  if (role === 'teacher') {
    return {
      uid: 'teacher_uid_1',
      role: 'teacher',
      staffId: 't_honey_quran',
      claimsVersion: 1,
      classrooms: ['honey'],
      subjects: ['quran', 'noor'],
    } as unknown as DecodedIdToken;
  }
  return {
    uid: 'student_uid_1001',
    role: 'student',
    studentId: '1001',
    classroomId: 'honey',
  } as unknown as DecodedIdToken;
}

const noopAsync = async () => undefined;

test('Test 1: All 10 Spelling days are locked by default across client and server', async () => {
  const { db } = createMockDb(createBaseUsersAndStudents());
  const serverSettings = await getCentralSpellingSettings(db);
  assert.equal(serverSettings.maxOpenDay, 0);
  assert.deepEqual(serverSettings.openedDays, []);

  assert.equal(DEFAULT_SPELLING_ACCESS_SETTINGS.maxOpenDay, 0);
  assert.deepEqual(DEFAULT_SPELLING_ACCESS_SETTINGS.openedDays, []);

  for (let d = 1; d <= 10; d++) {
    assert.equal(isSpellingDayOpen(d, DEFAULT_SPELLING_ACCESS_SETTINGS), false);
    assert.equal(isSpellingDayUnlocked({ day: d }), false);
  }

  // Student UI locks all 10 days and shows locked state with zero iframe/content
  for (const cid of ['honey', 'ocean', 'fun', 'train'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(SpellingLessonView, {
        student: makeStudent(cid, 1),
        spellingSettings: DEFAULT_SPELLING_ACCESS_SETTINGS,
        onClose: () => undefined,
      })
    );
    assert.ok(html.includes('data-spelling-locked-state="true"'));
    assert.ok(!html.includes('<iframe'));
    for (let d = 1; d <= 10; d++) {
      assert.ok(
        html.includes(`data-spelling-day="${d}" data-day-locked="true" disabled=""`),
        `${cid} day ${d} should be locked & disabled by default`
      );
    }

    const homeHtml = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(cid, 1),
        spellingSettings: DEFAULT_SPELLING_ACCESS_SETTINGS,
        onUpdateAvatar: noopAsync,
        onSelectDay: noopAsync,
        onSubmitAutoTask: async () => ({
          approved: true,
          score: 100,
          starsAwarded: 0,
          feedback: 'ok',
        }),
        onSubmitManualTask: async () => ({
          submitted: true,
          status: 'pending_review' as const,
          masteryVerified: false,
          awardedTier: 1,
          starsAwarded: 0,
          totalStars: 6,
          alreadySubmitted: false,
          rewardMeaning: 'ok',
          feedback: 'ok',
        }),
        onUploadRecording: async () => ({
          uploaded: true,
          deduplicated: false,
          replacedPrevious: false,
          starsAwarded: 0,
          submissionId: 'sub_1',
          recording: {
            bucket: 'student-recordings',
            mimeType: 'audio/mp4',
            sizeBytes: 100,
            durationSec: 2,
            sha256: 'abc',
            uploadedAt: '2026-12-15T00:00:00Z',
            hasRecording: true,
          },
        }),
        onLogout: () => undefined,
      })
    );
    assert.ok(homeHtml.includes('مغلق حاليًا لجميع الفصول'));
  }
});

test('Test 2 & 3: Supervisor opening Day 1 opens it for ALL 4 classrooms; Day 2 stays closed and out-of-order opening is rejected (409)', async () => {
  const { db, store } = createMockDb(createBaseUsersAndStudents());
  const handler = createSupervisorSpellingDaysHandler({
    verifyBearerToken: async () => tokenFor('supervisor'),
    getAdminDb: () => db,
    nowIso: () => '2026-12-15T03:00:00.000Z',
  });

  // Cannot skip Day 1 and open Day 2 directly
  const skipRes = await handler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 2 }),
    })
  );
  assert.equal(skipRes.status, 409);

  // Supervisor opens Day 1
  const open1Res = await handler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1 }),
    })
  );
  assert.equal(open1Res.status, 200);
  const body1 = (await open1Res.json()) as {
    opened: boolean;
    alreadyOpen: boolean;
    maxOpenDay: number;
    openedDays: number[];
    updatedByName: string;
  };
  assert.equal(body1.opened, true);
  assert.equal(body1.alreadyOpen, false);
  assert.equal(body1.maxOpenDay, 1);
  assert.deepEqual(body1.openedDays, [1]);

  // Saved centrally in academySettings/spelling & audited
  const savedDoc = store.get('academySettings/spelling');
  assert.equal(savedDoc?.maxOpenDay, 1);
  assert.deepEqual(savedDoc?.openedDays, [1]);
  const auditEntries = Array.from(store.entries()).filter(([k]) =>
    k.startsWith('auditLogs/')
  );
  assert.equal(auditEntries.length, 1);
  assert.equal(auditEntries[0][1].action, 'spelling_day_opened');
  assert.equal(auditEntries[0][1].day, 1);

  const clientSettings = normalizeSpellingAccessSettings(savedDoc);

  // Available in ALL 4 classrooms, while Days 2..10 remain locked
  for (const cid of ['honey', 'ocean', 'fun', 'train'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(SpellingLessonView, {
        student: makeStudent(cid, 1),
        spellingSettings: clientSettings,
        onClose: () => undefined,
      })
    );
    assert.ok(html.includes('data-spelling-day="1" data-day-locked="false"'));
    assert.ok(html.includes('data-spelling-day="2" data-day-locked="true" disabled=""'));
    assert.ok(html.includes('data-spelling-day="10" data-day-locked="true" disabled=""'));
    assert.ok(!html.includes('data-spelling-locked-state="true"'));
  }

  // Trying to jump to Day 3 while maxOpenDay is 1 fails with 409
  const jumpRes = await handler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 3 }),
    })
  );
  assert.equal(jumpRes.status, 409);
  assert.equal(store.get('academySettings/spelling')?.maxOpenDay, 1);

  // Opening Day 2 sequentially succeeds
  const open2Res = await handler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 2 }),
    })
  );
  assert.equal(open2Res.status, 200);
  const body2 = (await open2Res.json()) as { maxOpenDay: number; openedDays: number[] };
  assert.equal(body2.maxOpenDay, 2);
  assert.deepEqual(body2.openedDays, [1, 2]);
});

test('Test 4: Student modifying student.currentDay to 10 CANNOT bypass closed Spelling days', () => {
  const settingsDay1: SpellingAccessSettings = {
    maxOpenDay: 1,
    openedDays: [1],
    updatedAt: '2026-12-15T03:00:00.000Z',
    updatedByName: 'أ. رقية أحمد',
  };

  // Even with currentDay = 10 on student profile:
  const studentDay10 = makeStudent('fun', 10);

  // 1) With 0 open days, still locked completely
  const lockedHtml = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: studentDay10,
      spellingSettings: DEFAULT_SPELLING_ACCESS_SETTINGS,
      onClose: () => undefined,
    })
  );
  assert.ok(lockedHtml.includes('data-spelling-locked-state="true"'));
  assert.ok(lockedHtml.includes('data-spelling-day="10" data-day-locked="true" disabled=""'));

  // 2) With maxOpenDay = 1, view clamps to Day 1 and blocks Days 2..10
  const openDay1Html = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: studentDay10,
      spellingSettings: settingsDay1,
      lessonOverrides: {
        2: { googleDriveVideoUrl: 'https://drive.google.com/file/d/SECRET_DAY2/view' },
      },
      onClose: () => undefined,
    })
  );
  assert.ok(openDay1Html.includes('مادة التهجي — اليوم ١'));
  assert.ok(openDay1Html.includes('data-spelling-day="1" data-day-locked="false"'));
  assert.ok(openDay1Html.includes('data-spelling-day="2" data-day-locked="true" disabled=""'));
  assert.ok(openDay1Html.includes('data-spelling-day="10" data-day-locked="true" disabled=""'));
  assert.ok(!openDay1Html.includes('SECRET_DAY2'));
});

test('Test 5: Student and Teacher are blocked (403) from modifying Spelling unlock settings & Firestore rules forbid client writes', async () => {
  const { db, store } = createMockDb(createBaseUsersAndStudents());

  for (const role of ['student', 'teacher'] as const) {
    const handler = createSupervisorSpellingDaysHandler({
      verifyBearerToken: async () => tokenFor(role),
      getAdminDb: () => db,
    });
    const res = await handler(
      new Request('https://example.test/api/supervisor-spelling-days', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open_day', day: 1 }),
      })
    );
    assert.equal(res.status, 403, `${role} must be rejected with 403`);
  }

  // Unauthenticated caller fails with 401
  const unauthHandler = createSupervisorSpellingDaysHandler({
    verifyBearerToken: async () => {
      throw new AuthGuardError(401, 'رمز الدخول مفقود.');
    },
    getAdminDb: () => db,
  });
  const unauthRes = await unauthHandler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1 }),
    })
  );
  assert.equal(unauthRes.status, 401);

  // Forbidden client-supplied fields rejected with 400
  const supHandler = createSupervisorSpellingDaysHandler({
    verifyBearerToken: async () => tokenFor('supervisor'),
    getAdminDb: () => db,
  });
  const tamperRes = await supHandler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1, maxOpenDay: 10 }),
    })
  );
  assert.equal(tamperRes.status, 400);
  assert.equal(store.get('academySettings/spelling'), undefined);

  // Inspect firestore.rules to guarantee strict read-only academySettings/spelling & intact student rules
  const rulesText = fs.readFileSync(
    path.resolve(process.cwd(), 'firestore.rules'),
    'utf8'
  );
  assert.ok(
    rulesText.includes('match /academySettings/spelling'),
    'firestore.rules must explicitly define academySettings/spelling'
  );
  assert.ok(
    rulesText.includes('allow get: if isStudent() || isTeacher() || isSupervisor();')
  );
  assert.ok(
    rulesText.includes('allow list, create, update, delete: if false;')
  );
  assert.ok(
    rulesText.includes("incoming().diff(existing()).affectedKeys().hasOnly(['avatar', 'currentDay'])")
  );
});

test('Test 6: Backend endpoints reject closed Spelling day submissions (403) even when student.currentDay is 10', async () => {
  const { db } = createMockDb({
    ...createBaseUsersAndStudents(),
    'academySettings/spelling': {
      maxOpenDay: 1,
      openedDays: [1],
      updatedAt: '2026-12-15T03:00:00.000Z',
    },
  });

  // Direct guard check
  await assertSpellingDayOpen(db, 1);
  await assert.rejects(() => assertSpellingDayOpen(db, 2), /مغلق حاليًا/);

  // 1) tasks-submit rejects closed Spelling Day 2 with 403
  const autoHandler = createTasksSubmitHandler({
    verifyBearerToken: async () => tokenFor('student'),
    getAdminDb: () => db,
  });
  const autoClosedRes = await autoHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day: 2, subjectId: 'spelling', answer: { test: true } }),
    })
  );
  assert.equal(autoClosedRes.status, 403);

  // 2) tasks-submit-manual rejects closed Spelling Day 2 with 403
  const manualHandler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenFor('student'),
    getAdminDb: () => db,
  });
  const manualClosedRes = await manualHandler(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day: 2, subjectId: 'spelling', submission: {} }),
    })
  );
  assert.equal(manualClosedRes.status, 403);

  // 3) recordings-upload rejects closed Spelling Day 2 with 403
  const uploadHandler = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenFor('student'),
    getAdminDb: () => db,
  });
  const fd = new FormData();
  fd.append('day', '2');
  fd.append('subjectId', 'spelling');
  fd.append('durationSec', '4');
  fd.append('file', new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])], { type: 'audio/webm' }), 'rec.webm');
  const uploadClosedRes = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: fd,
    })
  );
  assert.equal(uploadClosedRes.status, 403);
});

test('Test 7 & 8: No auto-unlock on completion, and existing subjects/stars/permissions remain intact', async () => {
  // Check SpellingLessonView source has zero auto-unlock calls
  const spellingViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SpellingLessonView.tsx'),
    'utf8'
  );
  assert.ok(!spellingViewSrc.includes('openSpellingDay'));
  assert.ok(!spellingViewSrc.includes('updateStudentCurrentDay'));

  // Verify SupervisorDashboard renders central Spelling control tab cleanly without window.confirm/alert
  const supervisorSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SupervisorDashboard.tsx'),
    'utf8'
  );
  assert.ok(supervisorSrc.includes('data-supervisor-tab="spelling"'));
  assert.ok(supervisorSrc.includes('data-spelling-confirm-yes="true"'));

  const supervisorAccount: StaffAccount = {
    id: 'sup_ruqayyah',
    name: 'أ. رقية أحمد',
    title: 'المشرفة العامة',
    role: 'supervisor',
    subjects: ['english', 'noor', 'quran', 'math'],
    classrooms: ['honey', 'ocean', 'fun', 'train'],
  };
  const dashboardHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor: supervisorAccount,
      students: [makeStudent('honey', 1)],
      teachers: [],
      syncReady: true,
      sessionReviewEvents: [],
      spellingSettings: {
        maxOpenDay: 1,
        openedDays: [1],
        updatedAt: '2026-12-15T03:00:00.000Z',
        updatedByName: 'أ. رقية أحمد',
      },
      onReviewTask: noopAsync,
      onLogout: () => undefined,
    })
  );
  assert.ok(dashboardHtml.includes('data-supervisor-tab="spelling"'));
  assert.ok(dashboardHtml.includes('أيام التهجي'));

  // Existing English submission path remains intact
  const { db, store } = createMockDb(createBaseUsersAndStudents());
  const autoHandler = createTasksSubmitHandler({
    verifyBearerToken: async () => tokenFor('student'),
    getAdminDb: () => db,
  });
  const englishRes = await autoHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day: 1, subjectId: 'english', answer: { letter: 'A' } }),
    })
  );
  // Existing English submission awards +2 stars cleanly (6 -> 8) without interference from Spelling locks
  assert.equal(englishRes.status, 200);
  assert.equal(store.get('students/1001')?.stars, 8);
});

test('Test 9: Network failure preserves state (500) and concurrent simultaneous opens are idempotent without skipping days', async () => {
  const { db, store, setFailNextTransaction } = createMockDb(
    createBaseUsersAndStudents()
  );
  const handler = createSupervisorSpellingDaysHandler({
    verifyBearerToken: async () => tokenFor('supervisor'),
    getAdminDb: () => db,
    nowIso: () => '2026-12-15T03:00:00.000Z',
  });

  // 1) Network/DB error during transaction leaves state untouched
  setFailNextTransaction(new Error('Simulated Firestore network outage'));
  const failRes = await handler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1 }),
    })
  );
  assert.equal(failRes.status, 500);
  assert.equal(store.get('academySettings/spelling'), undefined);

  // 2) Two concurrent supervisor requests to open Day 1 simultaneously
  const [resA, resB] = await Promise.all([
    handler(
      new Request('https://example.test/api/supervisor-spelling-days', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open_day', day: 1 }),
      })
    ),
    handler(
      new Request('https://example.test/api/supervisor-spelling-days', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open_day', day: 1 }),
      })
    ),
  ]);

  assert.equal(resA.status, 200);
  assert.equal(resB.status, 200);
  const jsonA = (await resA.json()) as { alreadyOpen: boolean; maxOpenDay: number };
  const jsonB = (await resB.json()) as { alreadyOpen: boolean; maxOpenDay: number };
  assert.equal(jsonA.maxOpenDay, 1);
  assert.equal(jsonB.maxOpenDay, 1);
  assert.equal(Number(jsonA.alreadyOpen) + Number(jsonB.alreadyOpen), 1);
  assert.equal(store.get('academySettings/spelling')?.maxOpenDay, 1);
  assert.deepEqual(store.get('academySettings/spelling')?.openedDays, [1]);
});
