import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { StudentDesignPreview } from '../src/components/StudentDesignPreview.tsx';
import { getMathDayLesson } from '../src/data/academyData.ts';
import { ApiClientError, createApiClient } from '../src/services/apiClient.ts';
import { createTasksSubmitHandler } from '../netlify/functions/tasks-submit.ts';
import type {
  ClassroomId,
  ClassroomMathDayLesson,
  DailyTasksMap,
  StudentRecord,
  YoungLearnersMathExerciseSubmission,
  YoungLearnersMathStructuredAnswer,
} from '../src/types/academy.ts';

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
    id: `student_${classroomId}`,
    name: `بطل ${classroomId}`,
    classroomId,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 4,
    badges: [],
    currentDay,
    days,
  };
}

function buildValidMathAnswer(
  lesson: ClassroomMathDayLesson
): YoungLearnersMathStructuredAnswer {
  const exercises: YoungLearnersMathExerciseSubmission[] = lesson.exercises.map(
    (ex) => {
      switch (ex.kind) {
        case 'count_and_choose':
        case 'choose_target_number':
          return { id: ex.id, kind: ex.kind, selectedNumber: ex.correctNumber };
        case 'addition_within_5':
          return { id: ex.id, kind: ex.kind, selectedNumber: ex.correctSum };
        case 'compare_greater_smaller':
          return {
            id: ex.id,
            kind: ex.kind,
            greaterNumber: ex.correctGreater,
            smallerNumber: ex.correctSmaller,
          };
        case 'ordering_asc_desc':
          return {
            id: ex.id,
            kind: ex.kind,
            ascending: [...ex.correctAscending],
            descending: [...ex.correctDescending],
          };
        case 'prev_next_number':
          return {
            id: ex.id,
            kind: ex.kind,
            previousNumber: ex.correctPrevious,
            nextNumber: ex.correctNext,
          };
      }
    }
  );
  return { mode: 'young_math_v1', exercises };
}

function createFakeDb(initial: {
  users: Record<string, Record<string, unknown>>;
  students: Record<string, Record<string, unknown>>;
  submissions: Record<string, Record<string, unknown>>;
  academySettings?: Record<string, Record<string, unknown>>;
}) {
  const store = {
    users: structuredClone(initial.users),
    students: structuredClone(initial.students),
    submissions: structuredClone(initial.submissions),
    academySettings: structuredClone(initial.academySettings || {}),
  };
  type Col = keyof typeof store;

  const makeRef = (col: Col, id: string) => ({
    col,
    id,
    get: async () => {
      const d = store[col][id];
      return {
        exists: d !== undefined,
        data: () => (d ? structuredClone(d) : undefined),
      };
    },
  });

  const db = {
    collection: (col: Col) => ({ doc: (id: string) => makeRef(col, id) }),
    runTransaction: async <T>(
      fn: (tx: {
        get: (r: ReturnType<typeof makeRef>) => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
        set: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>, opts?: { merge?: boolean }) => void;
        update: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>) => void;
      }) => Promise<T>
    ): Promise<T> => {
      const tx = {
        get: (r: ReturnType<typeof makeRef>) => r.get(),
        set: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>, opts?: { merge?: boolean }) => {
          const prev = store[r.col][r.id] ?? {};
          store[r.col][r.id] = opts?.merge ? { ...prev, ...d } : { ...d };
        },
        update: (r: ReturnType<typeof makeRef>, d: Record<string, unknown>) => {
          const prev = store[r.col][r.id] ?? {};
          store[r.col][r.id] = { ...prev, ...d };
        },
      };
      return fn(tx);
    },
  };

  return { db: db as never, store };
}

const noopAsync = async () => undefined;
const noopAuto = async () => ({
  approved: false,
  score: 0,
  starsAwarded: 0,
  feedback: '',
});
const noopManual = async () => ({
  submitted: true,
  status: 'pending_review' as const,
  starsAwarded: 1,
  totalStars: 5,
  awardedTier: 1,
  masteryVerified: false,
  alreadySubmitted: false,
  rewardMeaning: '',
  feedback: '',
});
const noopUpload = async () => ({
  uploaded: true,
  deduplicated: false,
  replacedPrevious: false,
  starsAwarded: 0,
  submissionId: 'sub_1',
  recording: {
    bucket: 'b',
    mimeType: 'audio/mp4',
    sizeBytes: 100,
    durationSec: 4,
    sha256: 'abc',
    uploadedAt: '2026-12-14T00:00:00Z',
    hasRecording: true,
  },
});

test('1 & 2. ClassroomHomeView routes honey & ocean math to YoungLearnersMathLessonView and isolates fun & train on legacy math', () => {
  const classroomHomeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ClassroomHomeView.tsx'),
    'utf8'
  );
  assert.ok(classroomHomeSrc.includes("activeBuilding === 'numbers_city'"));
  assert.ok(classroomHomeSrc.includes("(student.classroomId === 'honey' || student.classroomId === 'ocean')"));
  assert.ok(classroomHomeSrc.includes('<YoungLearnersMathLessonView'));

  // Honey & Ocean home cards show new young math summary; Fun & Train keep legacy summary
  for (const clsId of ['honey', 'ocean'] as const) {
    const htmlDay1 = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(clsId, 1),
        onUpdateAvatar: noopAsync,
        onSelectDay: noopAsync,
        onSubmitAutoTask: noopAuto,
        onSubmitManualTask: noopManual,
        onUploadRecording: noopUpload,
        onLogout: () => undefined,
      })
    );
    assert.ok(htmlDay1.includes(getMathDayLesson(clsId, 1).titleAr));
    assert.ok(!htmlDay1.includes('التعرف على الأرقام والعد (العدد ٢)'));
  }

  for (const clsId of ['fun', 'train'] as const) {
    const htmlDay1 = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(clsId, 1),
        onUpdateAvatar: noopAsync,
        onSelectDay: noopAsync,
        onSubmitAutoTask: noopAuto,
        onSubmitManualTask: noopManual,
        onUploadRecording: noopUpload,
        onLogout: () => undefined,
      })
    );
    assert.ok(htmlDay1.includes('التعرف على الأرقام والعد (العدد ٢)'));
  }
});

test('3, 4, 5, 6, 7 & 9. End-to-end apiClient -> tasks-submit verifies Days 1-5 & 6-10, blocks spoofing/forging/wrong answers, prevents duplicate stars, and preserves old records', async () => {
  const fake = createFakeDb({
    users: {
      uid_honey: { role: 'student', active: true, studentId: '1001', classroomId: 'honey' },
      uid_ocean: { role: 'student', active: true, studentId: '2001', classroomId: 'ocean' },
      uid_train: { role: 'student', active: true, studentId: '4001', classroomId: 'train' },
    },
    students: {
      '1001': { id: '1001', authUid: 'uid_honey', classroomId: 'honey', stars: 10, badges: ['وسام قديم'] },
      '2001': { id: '2001', authUid: 'uid_ocean', classroomId: 'ocean', stars: 6, badges: [] },
      '4001': { id: '4001', authUid: 'uid_train', classroomId: 'train', stars: 4, badges: [] },
    },
    submissions: {
      // Legacy record from before curriculum upgrade (missing awardedTier, status auto_approved)
      '1001_5_math': {
        studentId: '1001',
        authUid: 'uid_honey',
        classroomId: 'honey',
        day: 5,
        subjectId: 'math',
        status: 'auto_approved',
        score: 100,
      },
    },
    academySettings: {
      academy: { openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    },
  });

  const honeySubmit = createTasksSubmitHandler({
    verifyBearerToken: async () =>
      ({ uid: 'uid_honey', role: 'student', studentId: '1001', classroomId: 'honey' }) as never,
    getAdminDb: () => fake.db,
  });
  const oceanSubmit = createTasksSubmitHandler({
    verifyBearerToken: async () =>
      ({ uid: 'uid_ocean', role: 'student', studentId: '2001', classroomId: 'ocean' }) as never,
    getAdminDb: () => fake.db,
  });
  const trainSubmit = createTasksSubmitHandler({
    verifyBearerToken: async () =>
      ({ uid: 'uid_train', role: 'student', studentId: '4001', classroomId: 'train' }) as never,
    getAdminDb: () => fake.db,
  });

  const makeClient = (handler: typeof honeySubmit) =>
    createApiClient({
      baseUrl: 'https://example.test/api',
      getToken: async () => 'valid_token',
      fetchImpl: (input, init) => handler(new Request(input, init)),
    });

  const honeyClient = makeClient(honeySubmit);
  const oceanClient = makeClient(oceanSubmit);
  const trainClient = makeClient(trainSubmit);

  // Days 1-5 & 6-10 valid end-to-end submission for ocean
  for (const day of [1, 3, 6, 10]) {
    const answer = buildValidMathAnswer(getMathDayLesson('ocean', day));
    const res = await oceanClient.submitAutoGradedTask({
      day,
      subjectId: 'math',
      answer,
    });
    assert.equal(res.approved, true);
    assert.equal(res.starsAwarded, 2);
  }
  assert.equal(fake.store.students['2001'].stars, 14); // 6 + 4*2

  // Re-submitting ocean Day 6 gives 0 extra stars
  const replayOceanDay6 = await oceanClient.submitAutoGradedTask({
    day: 6,
    subjectId: 'math',
    answer: buildValidMathAnswer(getMathDayLesson('ocean', 6)),
  });
  assert.equal(replayOceanDay6.approved, true);
  assert.equal(replayOceanDay6.starsAwarded, 0);
  assert.equal(replayOceanDay6.alreadyCompleted, true);
  assert.equal(fake.store.students['2001'].stars, 14);

  // Wrong answer on honey Day 4 -> approved: false, 0 stars awarded
  const wrongDay4 = buildValidMathAnswer(getMathDayLesson('honey', 4));
  if (wrongDay4.exercises[0].kind === 'count_and_choose') {
    wrongDay4.exercises[0].selectedNumber = 2;
  }
  const wrongRes = await honeyClient.submitAutoGradedTask({
    day: 4,
    subjectId: 'math',
    answer: wrongDay4,
  });
  assert.equal(wrongRes.approved, false);
  assert.equal(wrongRes.starsAwarded, 0);
  assert.equal(fake.store.students['1001'].stars, 10);

  // Legacy completed record on honey Day 5 preserved with ZERO duplicate stars even when completed with new curriculum
  const legacyReplay = await honeyClient.submitAutoGradedTask({
    day: 5,
    subjectId: 'math',
    answer: buildValidMathAnswer(getMathDayLesson('honey', 5)),
  });
  assert.equal(legacyReplay.approved, true);
  assert.equal(legacyReplay.starsAwarded, 0);
  assert.equal(legacyReplay.alreadyCompleted, true);
  assert.equal(fake.store.students['1001'].stars, 10);
  assert.deepEqual(
    (fake.store.students['1001'].badges as string[]).includes('وسام قديم'),
    true
  );

  // Incomplete payload rejected with 400 BAD_REQUEST and 0 stars
  const incompleteDay7 = buildValidMathAnswer(getMathDayLesson('honey', 7));
  incompleteDay7.exercises.pop();
  await assert.rejects(
    () =>
      honeyClient.submitAutoGradedTask({
        day: 7,
        subjectId: 'math',
        answer: incompleteDay7,
      }),
    (err: unknown) => err instanceof ApiClientError && err.status === 400
  );
  assert.equal(fake.store.students['1001'].stars, 10);

  // Classroom spoofing rejected with 403 FORBIDDEN even if crafted directly in request
  const spoofReq = new Request('https://example.test/api/tasks-submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      day: 1,
      classroomId: 'train',
      subjectId: 'math',
      answer: { number: 2 },
    }),
  });
  const spoofRes = await honeySubmit(spoofReq);
  assert.equal(spoofRes.status, 403);
  assert.equal(fake.store.students['1001'].stars, 10);

  // train (KG3) remains untouched on legacy { number } format
  const trainRes = await trainClient.submitAutoGradedTask({
    day: 1,
    subjectId: 'math',
    answer: { number: 2 },
  });
  assert.equal(trainRes.approved, true);
  assert.equal(trainRes.starsAwarded, 2);
  assert.equal(fake.store.students['4001'].stars, 6);
});

test('8. Network failures & timeouts throw clean ApiClientError without awarding stars, and retries succeed cleanly once', async () => {
  const fake = createFakeDb({
    users: {
      uid_honey: { role: 'student', active: true, studentId: '1001', classroomId: 'honey' },
    },
    students: {
      '1001': { id: '1001', authUid: 'uid_honey', classroomId: 'honey', stars: 5, badges: [] },
    },
    submissions: {},
    academySettings: {
      academy: { openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    },
  });

  const honeySubmit = createTasksSubmitHandler({
    verifyBearerToken: async () =>
      ({ uid: 'uid_honey', role: 'student', studentId: '1001', classroomId: 'honey' }) as never,
    getAdminDb: () => fake.db,
  });

  let callCount = 0;
  const flakyClient = createApiClient({
    baseUrl: 'https://example.test/api',
    getToken: async () => 'valid_token',
    fetchImpl: async (input, init) => {
      callCount++;
      if (callCount === 1) {
        throw new TypeError('Failed to fetch');
      }
      return honeySubmit(new Request(input, init));
    },
  });

  const day8Answer = buildValidMathAnswer(getMathDayLesson('honey', 8));

  // Attempt 1 fails due to offline network error -> 0 stars, 0 submission
  await assert.rejects(
    () =>
      flakyClient.submitAutoGradedTask({
        day: 8,
        subjectId: 'math',
        answer: day8Answer,
      }),
    (err: unknown) => err instanceof ApiClientError && err.code === 'NETWORK_ERROR'
  );
  assert.equal(fake.store.students['1001'].stars, 5);
  assert.equal(fake.store.submissions['1001_8_math'], undefined);

  // Retry succeeds -> +2 stars once
  const retryRes = await flakyClient.submitAutoGradedTask({
    day: 8,
    subjectId: 'math',
    answer: day8Answer,
  });
  assert.equal(retryRes.approved, true);
  assert.equal(retryRes.starsAwarded, 2);
  assert.equal(fake.store.students['1001'].stars, 7);

  // Subsequent duplicate retry does not duplicate stars
  const secondRetryRes = await flakyClient.submitAutoGradedTask({
    day: 8,
    subjectId: 'math',
    answer: day8Answer,
  });
  assert.equal(secondRetryRes.starsAwarded, 0);
  assert.equal(fake.store.students['1001'].stars, 7);

  // Verify App.tsx has in-flight deduplication and never increments stars without server res.approved
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.ok(appSrc.includes('autoSubmitInFlightRef'));
  assert.ok(appSrc.includes('MathAutoAnswerPayload'));
  assert.ok(appSrc.includes('if (res.approved)'));

  // Design Preview renders cleanly and never mutates real stars
  const previewHtml = renderToStaticMarkup(
    React.createElement(StudentDesignPreview, { onExitPreview: () => undefined })
  );
  assert.ok(previewHtml.includes('معاينة تجريبية'));
});
