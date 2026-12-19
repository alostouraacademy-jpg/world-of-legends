import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Firestore } from 'firebase-admin/firestore';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  assertAcademyDayOpen,
  getAcademySettings,
  migrateLegacySpellingToAcademy,
} from '../netlify/functions/_shared/academyAccess.ts';
import { AuthGuardError } from '../netlify/functions/_shared/authGuard.ts';
import { getCentralSpellingSettings } from '../netlify/functions/_shared/spellingAccess.ts';
import { createRecordingsUploadHandler } from '../netlify/functions/recordings-upload.ts';
import { createSupervisorAcademyDaysHandler } from '../netlify/functions/supervisor-academy-days.ts';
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
  DEFAULT_ACADEMY_ACCESS_SETTINGS,
  isAcademyDayOpen,
  normalizeAcademyAccessSettings,
  type AcademyAccessSettings,
} from '../src/services/academySettingsService.ts';
import {
  DEFAULT_SPELLING_ACCESS_SETTINGS,
  isSpellingDayOpen,
} from '../src/services/spellingSettingsService.ts';
import type {
  ClassroomId,
  DailyTasksMap,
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

test('Test 1: All 10 Spelling days are locked by default across client and server (central academySettings/academy)', async () => {
  const { db } = createMockDb(createBaseUsersAndStudents());

  // Central authoritative defaults
  const academyServerSettings = await getAcademySettings(db);
  assert.deepEqual(academyServerSettings.openedDays, []);
  assert.deepEqual(DEFAULT_ACADEMY_ACCESS_SETTINGS.openedDays, []);

  // Legacy compatibility defaults remain locked as well
  const legacyServerSettings = await getCentralSpellingSettings(db);
  assert.equal(legacyServerSettings.maxOpenDay, 0);
  assert.deepEqual(legacyServerSettings.openedDays, []);
  assert.equal(DEFAULT_SPELLING_ACCESS_SETTINGS.maxOpenDay, 0);
  assert.deepEqual(DEFAULT_SPELLING_ACCESS_SETTINGS.openedDays, []);

  for (let d = 1; d <= 10; d++) {
    assert.equal(isAcademyDayOpen(d, DEFAULT_ACADEMY_ACCESS_SETTINGS), false);
    assert.equal(isSpellingDayOpen(d, DEFAULT_SPELLING_ACCESS_SETTINGS), false);
    assert.equal(
      isSpellingDayUnlocked({
        day: d,
        academySettings: DEFAULT_ACADEMY_ACCESS_SETTINGS,
        academySettingsLoaded: true,
      }),
      false
    );
  }

  // Student UI locks all 10 days and shows locked state with zero iframe/content
  for (const cid of ['honey', 'ocean', 'fun', 'train'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(SpellingLessonView, {
        student: makeStudent(cid, 1),
        academySettings: DEFAULT_ACADEMY_ACCESS_SETTINGS,
        academySettingsLoaded: true,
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
        academySettings: DEFAULT_ACADEMY_ACCESS_SETTINGS,
        academySettingsLoaded: true,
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

test('Test 2 & 3: Central supervisor-academy-days opens Day 1 for ALL 4 classrooms, migrates legacy spelling safely, and legacy supervisor-spelling-days returns 410 Gone with zero writes', async () => {
  // 1) Legacy endpoint is permanently disabled (410 Gone) and performs zero writes
  const legacyMock = createMockDb(createBaseUsersAndStudents());
  const legacyHandler = createSupervisorSpellingDaysHandler({
    verifyBearerToken: async () => tokenFor('supervisor'),
    getAdminDb: () => legacyMock.db,
  });
  const legacyRes = await legacyHandler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1 }),
    })
  );
  assert.equal(legacyRes.status, 410);
  const legacyBody = (await legacyRes.json()) as {
    code?: string;
    replacementEndpoint?: string;
  };
  assert.equal(legacyBody.code, 'LEGACY_ENDPOINT_GONE');
  assert.equal(legacyBody.replacementEndpoint, '/api/supervisor-academy-days');
  assert.equal(legacyMock.store.get('academySettings/spelling'), undefined);
  assert.equal(legacyMock.store.get('academySettings/academy'), undefined);

  // 2) Migration compatibility: legacy academySettings/spelling migrates to central doc without mutating legacy doc
  const migrationMock = createMockDb({
    ...createBaseUsersAndStudents(),
    'academySettings/spelling': {
      maxOpenDay: 2,
      openedDays: [1, 2],
      updatedAt: '2026-12-14T10:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
  });
  const migrated = await migrateLegacySpellingToAcademy(migrationMock.db);
  assert.deepEqual(migrated.openedDays, [1, 2]);
  assert.deepEqual(migrationMock.store.get('academySettings/academy')?.openedDays, [1, 2]);
  assert.deepEqual(migrationMock.store.get('academySettings/spelling')?.openedDays, [1, 2]);
  assert.equal(migrationMock.store.get('academySettings/spelling')?.maxOpenDay, 2);

  // 3) Central supervisor-academy-days manages academySettings/academy for all 4 classrooms
  const { db, store } = createMockDb(createBaseUsersAndStudents());
  const handler = createSupervisorAcademyDaysHandler({
    verifyBearerToken: async () => tokenFor('supervisor'),
    getAdminDb: () => db,
    nowIso: () => '2026-12-15T03:00:00.000Z',
  });

  // Supervisor opens Day 1
  const open1Res = await handler(
    new Request('https://example.test/api/supervisor-academy-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1 }),
    })
  );
  assert.equal(open1Res.status, 200);
  const body1 = (await open1Res.json()) as {
    success: boolean;
    action: string;
    day: number;
    openedDays: number[];
    updatedByName: string;
  };
  assert.equal(body1.success, true);
  assert.equal(body1.action, 'open_day');
  assert.equal(body1.day, 1);
  assert.deepEqual(body1.openedDays, [1]);

  // Saved centrally in academySettings/academy & audited (never writes to academySettings/spelling)
  const savedDoc = store.get('academySettings/academy');
  assert.deepEqual(savedDoc?.openedDays, [1]);
  assert.equal(store.get('academySettings/spelling'), undefined);
  const auditEntries = Array.from(store.entries()).filter(([k]) =>
    k.startsWith('auditLogs/')
  );
  assert.equal(auditEntries.length, 1);
  assert.equal(auditEntries[0][1].action, 'academy_day_opened');
  assert.equal(auditEntries[0][1].day, 1);

  const clientSettings = normalizeAcademyAccessSettings(savedDoc);

  // Available in ALL 4 classrooms, while Days 2..10 remain locked
  for (const cid of ['honey', 'ocean', 'fun', 'train'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(SpellingLessonView, {
        student: makeStudent(cid, 1),
        academySettings: clientSettings,
        academySettingsLoaded: true,
        onClose: () => undefined,
      })
    );
    assert.ok(html.includes('data-spelling-day="1" data-day-locked="false"'));
    assert.ok(html.includes('data-spelling-day="2" data-day-locked="true" disabled=""'));
    assert.ok(html.includes('data-spelling-day="10" data-day-locked="true" disabled=""'));
    assert.ok(!html.includes('data-spelling-locked-state="true"'));
  }

  // Cumulative open_day for Day 3 opens [1, 2, 3], and close_day for Day 2 removes only Day 2 -> [1, 3]
  const open3Res = await handler(
    new Request('https://example.test/api/supervisor-academy-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 3 }),
    })
  );
  assert.equal(open3Res.status, 200);
  const body3 = (await open3Res.json()) as { openedDays: number[] };
  assert.deepEqual(body3.openedDays, [1, 2, 3]);

  const close2Res = await handler(
    new Request('https://example.test/api/supervisor-academy-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'close_day', day: 2 }),
    })
  );
  assert.equal(close2Res.status, 200);
  const closeBody2 = (await close2Res.json()) as { openedDays: number[] };
  assert.deepEqual(closeBody2.openedDays, [1, 3]);
  assert.deepEqual(store.get('academySettings/academy')?.openedDays, [1, 3]);
});

test('Test 4: Student modifying student.currentDay to 10 CANNOT bypass closed Spelling days', () => {
  const settingsDay1: AcademyAccessSettings = {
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
      academySettings: DEFAULT_ACADEMY_ACCESS_SETTINGS,
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.ok(lockedHtml.includes('data-spelling-locked-state="true"'));
  assert.ok(lockedHtml.includes('data-spelling-day="10" data-day-locked="true" disabled=""'));

  // 2) With only Day 1 opened centrally, view clamps to Day 1 and blocks Days 2..10
  const openDay1Html = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: studentDay10,
      academySettings: settingsDay1,
      academySettingsLoaded: true,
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

test('Test 5: Student and Teacher are blocked (403) on both central and legacy endpoints & Firestore rules forbid client writes', async () => {
  const { db, store } = createMockDb(createBaseUsersAndStudents());

  for (const role of ['student', 'teacher'] as const) {
    const centralHandler = createSupervisorAcademyDaysHandler({
      verifyBearerToken: async () => tokenFor(role),
      getAdminDb: () => db,
    });
    const centralRes = await centralHandler(
      new Request('https://example.test/api/supervisor-academy-days', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open_day', day: 1 }),
      })
    );
    assert.equal(centralRes.status, 403, `${role} must be rejected with 403 on central endpoint`);

    const legacyHandler = createSupervisorSpellingDaysHandler({
      verifyBearerToken: async () => tokenFor(role),
      getAdminDb: () => db,
    });
    const legacyRes = await legacyHandler(
      new Request('https://example.test/api/supervisor-spelling-days', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open_day', day: 1 }),
      })
    );
    assert.equal(legacyRes.status, 403, `${role} must be rejected with 403 on legacy endpoint`);
  }

  // Unauthenticated caller fails with 401 on both endpoints
  const unauthCentral = createSupervisorAcademyDaysHandler({
    verifyBearerToken: async () => {
      throw new AuthGuardError(401, 'رمز الدخول مفقود.');
    },
    getAdminDb: () => db,
  });
  const unauthCentralRes = await unauthCentral(
    new Request('https://example.test/api/supervisor-academy-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1 }),
    })
  );
  assert.equal(unauthCentralRes.status, 401);

  const unauthLegacy = createSupervisorSpellingDaysHandler({
    verifyBearerToken: async () => {
      throw new AuthGuardError(401, 'رمز الدخول مفقود.');
    },
    getAdminDb: () => db,
  });
  const unauthLegacyRes = await unauthLegacy(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1 }),
    })
  );
  assert.equal(unauthLegacyRes.status, 401);

  // Forbidden client-supplied fields rejected with 400 on central endpoint
  const supHandler = createSupervisorAcademyDaysHandler({
    verifyBearerToken: async () => tokenFor('supervisor'),
    getAdminDb: () => db,
  });
  const tamperRes = await supHandler(
    new Request('https://example.test/api/supervisor-academy-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1, maxOpenDay: 10 }),
    })
  );
  assert.equal(tamperRes.status, 400);
  assert.equal(store.get('academySettings/academy'), undefined);
  assert.equal(store.get('academySettings/spelling'), undefined);

  // Inspect firestore.rules to guarantee strict read-only academySettings/academy & academySettings/spelling & intact student rules
  const rulesText = fs.readFileSync(
    path.resolve(process.cwd(), 'firestore.rules'),
    'utf8'
  );
  assert.ok(
    rulesText.includes('match /academySettings/academy'),
    'firestore.rules must explicitly define academySettings/academy'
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
    'academySettings/academy': {
      openedDays: [1],
      updatedAt: '2026-12-15T03:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
  });

  // Direct central guard check against academySettings/academy
  await assertAcademyDayOpen(db, 1);
  await assert.rejects(() => assertAcademyDayOpen(db, 2), /مغلق حاليًا/);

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

test('Test 7 & 8: No auto-unlock on completion, Supervisor renders central academy panel, and existing subjects/stars/permissions remain intact', async () => {
  // Check SpellingLessonView source has zero auto-unlock calls
  const spellingViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SpellingLessonView.tsx'),
    'utf8'
  );
  assert.ok(!spellingViewSrc.includes('openSpellingDay'));
  assert.ok(!spellingViewSrc.includes('openAcademyDay'));
  assert.ok(!spellingViewSrc.includes('updateStudentCurrentDay'));

  // Verify SupervisorDashboard renders central academy days control tab cleanly
  const supervisorSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SupervisorDashboard.tsx'),
    'utf8'
  );
  assert.ok(supervisorSrc.includes('data-supervisor-tab="spelling"'));
  assert.ok(supervisorSrc.includes('data-supervisor-tab-academy="true"'));
  assert.ok(supervisorSrc.includes('data-supervisor-academy-days-panel="true"'));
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
      academySettings: {
        openedDays: [1],
        updatedAt: '2026-12-15T03:00:00.000Z',
        updatedByName: 'أ. رقية أحمد',
      },
      onReviewTask: noopAsync,
      onLogout: () => undefined,
    })
  );
  assert.ok(dashboardHtml.includes('data-supervisor-tab="spelling"'));
  assert.ok(dashboardHtml.includes('data-supervisor-tab-academy="true"'));
  assert.ok(dashboardHtml.includes('إدارة أيام الأكاديمية'));

  // Existing English submission path remains intact when Day 1 is open centrally
  const { db, store } = createMockDb({
    ...createBaseUsersAndStudents(),
    'academySettings/academy': {
      openedDays: [1],
      updatedAt: '2026-12-15T03:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
  });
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
  // Existing English submission awards +2 stars cleanly (6 -> 8) when Day 1 is centrally open
  assert.equal(englishRes.status, 200);
  assert.equal(store.get('students/1001')?.stars, 8);
});

test('Test 9: Network failure preserves state (500) and concurrent simultaneous opens on central endpoint are idempotent; legacy endpoint stays 410 Gone', async () => {
  const { db, store, setFailNextTransaction } = createMockDb(
    createBaseUsersAndStudents()
  );
  const handler = createSupervisorAcademyDaysHandler({
    verifyBearerToken: async () => tokenFor('supervisor'),
    getAdminDb: () => db,
    nowIso: () => '2026-12-15T03:00:00.000Z',
  });

  // 1) Network/DB error during transaction leaves central state untouched
  setFailNextTransaction(new Error('Simulated Firestore network outage'));
  const failRes = await handler(
    new Request('https://example.test/api/supervisor-academy-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 1 }),
    })
  );
  assert.equal(failRes.status, 500);
  assert.equal(store.get('academySettings/academy'), undefined);

  // 2) Two concurrent supervisor requests to open Day 1 simultaneously on central endpoint
  const [resA, resB] = await Promise.all([
    handler(
      new Request('https://example.test/api/supervisor-academy-days', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open_day', day: 1 }),
      })
    ),
    handler(
      new Request('https://example.test/api/supervisor-academy-days', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'open_day', day: 1 }),
      })
    ),
  ]);

  assert.equal(resA.status, 200);
  assert.equal(resB.status, 200);
  const jsonA = (await resA.json()) as { success: boolean; openedDays: number[] };
  const jsonB = (await resB.json()) as { success: boolean; openedDays: number[] };
  assert.equal(jsonA.success, true);
  assert.equal(jsonB.success, true);
  assert.deepEqual(jsonA.openedDays, [1]);
  assert.deepEqual(jsonB.openedDays, [1]);
  assert.deepEqual(store.get('academySettings/academy')?.openedDays, [1]);
  assert.equal(store.get('academySettings/spelling'), undefined);

  // 3) Legacy endpoint still refuses with 410 Gone and leaves state untouched
  const legacyHandler = createSupervisorSpellingDaysHandler({
    verifyBearerToken: async () => tokenFor('supervisor'),
    getAdminDb: () => db,
  });
  const legacyRes = await legacyHandler(
    new Request('https://example.test/api/supervisor-spelling-days', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'open_day', day: 2 }),
    })
  );
  assert.equal(legacyRes.status, 410);
  assert.deepEqual(store.get('academySettings/academy')?.openedDays, [1]);
  assert.equal(store.get('academySettings/spelling'), undefined);
});
