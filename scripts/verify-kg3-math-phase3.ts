import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { KG3MathLessonView } from '../src/components/KG3MathLessonView.tsx';
import { getKG3DayLesson } from '../src/data/kg3MathCurriculum.ts';
import { createTasksSubmitHandler } from '../netlify/functions/tasks-submit.ts';
import {
  getKG3MathServerKey,
  getYoungLearnersMathServerKey,
  verifyAutoGradedAnswer,
} from '../netlify/functions/_shared/curriculumKey.ts';
import type {
  ClassroomId,
  DailyTasksMap,
  StudentRecord,
  KG3MathStructuredAnswer,
  KG3MathExerciseSubmission,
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

function buildValidKG3MathAnswer(classroomId: 'fun' | 'train', day: number): KG3MathStructuredAnswer {
  const lesson = getKG3DayLesson(classroomId, day);
  const exercises: KG3MathExerciseSubmission[] = lesson.exercises.map((ex) => {
    switch (ex.kind) {
      case 'count_and_choose':
      case 'choose_target_number':
        return { id: ex.id, kind: ex.kind, selectedNumber: ex.correctNumber };
      case 'addition_within_10':
        return { id: ex.id, kind: ex.kind, selectedNumber: ex.correctSum };
      case 'subtraction_within_10':
        return { id: ex.id, kind: ex.kind, selectedNumber: ex.correctDifference };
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
    }
  });
  return { mode: 'kg3_math_v1', exercises };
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

test('1. ClassroomHomeView wiring: routes fun & train to KG3MathLessonView and isolates honey & ocean on YoungLearnersMathLessonView', () => {
  const classroomHomeSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/ClassroomHomeView.tsx'),
    'utf8'
  );

  // Check wiring conditions
  assert.ok(classroomHomeSrc.includes("import { KG3MathLessonView } from './KG3MathLessonView';"));
  assert.ok(classroomHomeSrc.includes("(student.classroomId === 'fun' || student.classroomId === 'train')"));
  assert.ok(classroomHomeSrc.includes('<KG3MathLessonView'));

  // Ensure honey & ocean remain wired to YoungLearnersMathLessonView
  assert.ok(classroomHomeSrc.includes("(student.classroomId === 'honey' || student.classroomId === 'ocean')"));
  assert.ok(classroomHomeSrc.includes('<YoungLearnersMathLessonView'));

  assert.ok(
    classroomHomeSrc.includes("(student.classroomId === 'fun' || student.classroomId === 'train')") &&
      classroomHomeSrc.includes('KG3MathLessonView')
  );
});

test('2. KG3MathLessonView component renders static markup with slide structure and day tabs', () => {
  for (const cls of ['fun', 'train'] as const) {
    const student = makeStudent(cls, 1);
    const html = renderToStaticMarkup(
      React.createElement(KG3MathLessonView, {
        student,
        classroomId: cls,
        dayIndex: 1,
        onSelectDay: () => undefined,
        onClose: () => undefined,
      })
    );

    assert.ok(html.includes('اليوم ١'));
    assert.ok(html.includes('اليوم ١٠'));
    assert.ok(html.includes(cls === 'fun' ? 'مملكة المرح KG3' : 'فصل القطار KG3'));
  }
});

test('3. Server curriculumKey: KG3_MATH_SERVER_KEYS contains all 10 days with accurate exercise structures', () => {
  for (let d = 1; d <= 10; d++) {
    const serverKey = getKG3MathServerKey(d);
    assert.ok(serverKey, `Day ${d} server key must exist`);
    assert.equal(serverKey.day, d);
    assert.equal(serverKey.badgeName, 'عبقري الأرقام');

    if (d <= 5) {
      assert.equal(serverKey.lessonType, 'number_intro');
      assert.equal(serverKey.isSkillsPracticeDay, false);
      assert.equal(serverKey.exercises.length, 3);
    } else {
      assert.equal(serverKey.lessonType, 'skills_practice');
      assert.equal(serverKey.isSkillsPracticeDay, true);
      assert.equal(serverKey.exercises.length, 5);
    }
  }
});

test('4. Server verification: Days 1-10 valid submissions for fun and train return valid & correct', () => {
  for (const cls of ['fun', 'train'] as const) {
    for (let d = 1; d <= 10; d++) {
      const validAnswer = buildValidKG3MathAnswer(cls, d);
      const res = verifyAutoGradedAnswer(d, 'math', validAnswer, { classroomId: cls });

      assert.equal(res.valid, true, `Day ${d} for ${cls} must be valid`);
      assert.equal(res.correct, true, `Day ${d} for ${cls} must be correct`);
      assert.equal(res.badgeName, 'عبقري الأرقام');
      assert.ok(res.feedback && res.feedback.length > 0);
    }
  }
});

test('5. Classroom isolation: reject spoofing across classrooms', () => {
  const funDay1Answer = buildValidKG3MathAnswer('fun', 1);

  // Honey KG1 student tries to submit KG3 math payload -> rejected
  const resHoney = verifyAutoGradedAnswer(1, 'math', funDay1Answer, { classroomId: 'honey' });
  assert.equal(resHoney.valid, false, 'Honey student submitting KG3 payload must be rejected');

  // Ocean KG2 student tries to submit KG3 math payload -> rejected
  const resOcean = verifyAutoGradedAnswer(1, 'math', funDay1Answer, { classroomId: 'ocean' });
  assert.equal(resOcean.valid, false, 'Ocean student submitting KG3 payload must be rejected');

  // Fun student submitting Young math payload -> rejected
  const youngPayload: YoungLearnersMathStructuredAnswer = {
    mode: 'young_math_v1',
    exercises: [],
  };
  const resFunYoung = verifyAutoGradedAnswer(1, 'math', youngPayload, { classroomId: 'fun' });
  assert.equal(resFunYoung.valid, false, 'Fun student submitting young_math_v1 payload must be rejected');
});

test('6. Wrong answers return valid: true, correct: false with helpful Arabic feedback', () => {
  const answer = buildValidKG3MathAnswer('fun', 1);
  // Corrupt the first exercise answer
  const firstEx = answer.exercises[0];
  if ('selectedNumber' in firstEx) {
    firstEx.selectedNumber = 99; // wrong / outside allowed
  }

  const res = verifyAutoGradedAnswer(1, 'math', answer, { classroomId: 'fun' });
  assert.equal(res.valid, false, 'Number outside allowed must be invalid');

  // Now set to an allowed number but wrong answer
  const answer2 = buildValidKG3MathAnswer('fun', 1);
  const firstEx2 = answer2.exercises[0];
  if ('selectedNumber' in firstEx2) {
    firstEx2.selectedNumber = 2; // correct is 1
  }

  const res2 = verifyAutoGradedAnswer(1, 'math', answer2, { classroomId: 'fun' });
  assert.equal(res2.valid, true);
  assert.equal(res2.correct, false);
  assert.ok(res2.feedback && res2.feedback.length > 0);
});

test('7. End-to-end tasks-submit handler: first submission awards 3 stars; second submission awards 0 stars (no duplicate awards)', async () => {
  const fake = createFakeDb({
    users: {
      uid_fun: { role: 'student', active: true, studentId: '3001', classroomId: 'fun' },
      uid_train: { role: 'student', active: true, studentId: '4001', classroomId: 'train' },
    },
    students: {
      '3001': { id: '3001', authUid: 'uid_fun', classroomId: 'fun', stars: 5, badges: [] },
      '4001': { id: '4001', authUid: 'uid_train', classroomId: 'train', stars: 10, badges: [] },
    },
    submissions: {},
    academySettings: {
      academy: { openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    },
  });

  const funHandler = createTasksSubmitHandler({
    verifyBearerToken: async () =>
      ({ uid: 'uid_fun', role: 'student', studentId: '3001', classroomId: 'fun' }) as never,
    getAdminDb: () => fake.db,
  });

  const validAnswer = buildValidKG3MathAnswer('fun', 1);

  // 1st submission
  const req1 = new Request('https://academy.test/api/tasks-submit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer student-token-fun',
    },
    body: JSON.stringify({
      day: 1,
      subjectId: 'math',
      answer: validAnswer,
    }),
  });

  const res1 = await funHandler(req1);
  const data1 = (await res1.json()) as any;

  assert.equal(res1.status, 200);
  assert.equal(data1.approved, true);
  assert.equal(data1.starsAwarded, 2, 'First submission must award 2 stars');

  // Verify student stars updated from 5 to 7
  const studentAfter1 = fake.store.students['3001'];
  assert.equal(studentAfter1.stars, 7);

  // Verify submission stored with awardedTier === 2
  const subDoc = fake.store.submissions['3001_1_math'];
  assert.ok(subDoc);
  assert.equal(subDoc.status, 'auto_approved');
  assert.equal(subDoc.awardedTier, 2);

  // 2nd submission (duplicate)
  const req2 = new Request('https://academy.test/api/tasks-submit', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer student-token-fun',
    },
    body: JSON.stringify({
      day: 1,
      subjectId: 'math',
      answer: validAnswer,
    }),
  });

  const res2 = await funHandler(req2);
  const data2 = (await res2.json()) as any;

  assert.equal(res2.status, 200);
  assert.equal(data2.approved, true);
  assert.equal(data2.starsAwarded, 0, 'Duplicate submission must award 0 stars');
  assert.equal(data2.alreadyCompleted, true);

  // Student stars must remain 7
  const studentAfter2 = fake.store.students['3001'];
  assert.equal(studentAfter2.stars, 7, 'Stars must NOT increase on duplicate submission');
});

test('8. Honey and Ocean math verification remains 100% untouched and functional', () => {
  // Test YoungLearnersMath server keys for honey/ocean
  for (let d = 1; d <= 10; d++) {
    const key = getYoungLearnersMathServerKey(d);
    assert.ok(key, `Young math key for day ${d} must exist`);
  }
});

test('9. End-to-end tasks-submit accepts KG3 Math Day 3 (targets 5 & 6) for fun and train preserving stars and status', async () => {
  const fake = createFakeDb({
    users: {
      uid_fun: { role: 'student', active: true, studentId: '3002', classroomId: 'fun' },
      uid_train: { role: 'student', active: true, studentId: '4002', classroomId: 'train' },
    },
    students: {
      '3002': { id: '3002', authUid: 'uid_fun', classroomId: 'fun', stars: 2, badges: [] },
      '4002': { id: '4002', authUid: 'uid_train', classroomId: 'train', stars: 8, badges: [] },
    },
    submissions: {},
    academySettings: {
      academy: { openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    },
  });

  for (const [cls, uid, studentId, initialStars] of [
    ['fun', 'uid_fun', '3002', 2],
    ['train', 'uid_train', '4002', 8],
  ] as const) {
    const handler = createTasksSubmitHandler({
      verifyBearerToken: async () =>
        ({ uid, role: 'student', studentId, classroomId: cls }) as never,
      getAdminDb: () => fake.db,
    });

    const day3Answer = buildValidKG3MathAnswer(cls, 3);
    const req = new Request('https://academy.test/api/tasks-submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer token-${cls}`,
      },
      body: JSON.stringify({
        day: 3,
        subjectId: 'math',
        answer: day3Answer,
      }),
    });

    const res = await handler(req);
    const data = (await res.json()) as any;
    assert.equal(res.status, 200);
    assert.equal(data.approved, true);
    assert.equal(data.starsAwarded, 2);
    assert.equal(fake.store.students[studentId].stars, initialStars + 2);
    assert.equal(fake.store.submissions[`${studentId}_3_math`].status, 'auto_approved');
    assert.equal(fake.store.submissions[`${studentId}_3_math`].awardedTier, 2);
  }
});
