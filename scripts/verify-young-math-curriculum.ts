import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HONEY_KG1_MATH_CURRICULUM,
  OCEAN_KG2_MATH_CURRICULUM,
  TEN_DAY_CURRICULUM,
  getMathCurriculumForClassroom,
  getMathDayLesson,
} from '../src/data/academyData.ts';
import {
  getYoungLearnersMathServerKey,
  verifyAutoGradedAnswer,
} from '../netlify/functions/_shared/curriculumKey.ts';
import { createTasksSubmitHandler } from '../netlify/functions/tasks-submit.ts';
import type {
  ClassroomMathDayLesson,
  YoungLearnersMathExerciseSubmission,
  YoungLearnersMathStructuredAnswer,
} from '../src/types/academy.ts';

function buildValidMathAnswerFromLesson(
  lesson: ClassroomMathDayLesson
): YoungLearnersMathStructuredAnswer {
  const exercises: YoungLearnersMathExerciseSubmission[] = lesson.exercises.map(
    (ex) => {
      switch (ex.kind) {
        case 'count_and_choose':
        case 'choose_target_number':
          return {
            id: ex.id,
            kind: ex.kind,
            selectedNumber: ex.correctNumber,
          };
        case 'addition_within_5':
          return {
            id: ex.id,
            kind: 'addition_within_5',
            selectedNumber: ex.correctSum,
          };
        case 'compare_greater_smaller':
          return {
            id: ex.id,
            kind: 'compare_greater_smaller',
            greaterNumber: ex.correctGreater,
            smallerNumber: ex.correctSmaller,
          };
        case 'ordering_asc_desc':
          return {
            id: ex.id,
            kind: 'ordering_asc_desc',
            ascending: [...ex.correctAscending],
            descending: [...ex.correctDescending],
          };
        case 'prev_next_number':
          return {
            id: ex.id,
            kind: 'prev_next_number',
            previousNumber: ex.correctPrevious,
            nextNumber: ex.correctNext,
          };
      }
    }
  );

  return {
    mode: 'young_math_v1',
    exercises,
  };
}

function createFakeDb(initial: {
  users: Record<string, Record<string, unknown>>;
  students: Record<string, Record<string, unknown>>;
  submissions: Record<string, Record<string, unknown>>;
}) {
  const store = {
    users: structuredClone(initial.users),
    students: structuredClone(initial.students),
    submissions: structuredClone(initial.submissions),
  };

  type ColName = keyof typeof store;

  const makeRef = (col: ColName, id: string) => ({
    col,
    id,
    get: async () => {
      const data = store[col][id];
      return {
        exists: data !== undefined,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
  });

  const db = {
    collection: (col: ColName) => ({
      doc: (id: string) => makeRef(col, id),
    }),
    runTransaction: async <T>(
      fn: (tx: {
        get: (
          ref: ReturnType<typeof makeRef>
        ) => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
        set: (
          ref: ReturnType<typeof makeRef>,
          data: Record<string, unknown>,
          opts?: { merge?: boolean }
        ) => void;
        update: (
          ref: ReturnType<typeof makeRef>,
          data: Record<string, unknown>
        ) => void;
      }) => Promise<T>
    ): Promise<T> => {
      const tx = {
        get: (ref: ReturnType<typeof makeRef>) => ref.get(),
        set: (
          ref: ReturnType<typeof makeRef>,
          data: Record<string, unknown>,
          opts?: { merge?: boolean }
        ) => {
          const prev = store[ref.col][ref.id] ?? {};
          store[ref.col][ref.id] = opts?.merge ? { ...prev, ...data } : { ...data };
        },
        update: (ref: ReturnType<typeof makeRef>, data: Record<string, unknown>) => {
          const prev = store[ref.col][ref.id] ?? {};
          store[ref.col][ref.id] = { ...prev, ...data };
        },
      };
      return fn(tx);
    },
  };

  return { db: db as never, store };
}

test('1. honey (KG1) and ocean (KG2) have 100% identical math content, questions, activities, order, and evaluation across Days 1-10', () => {
  const honey = getMathCurriculumForClassroom('honey');
  const ocean = getMathCurriculumForClassroom('ocean');

  assert.equal(honey.classroomId, 'honey');
  assert.equal(honey.grade, 'KG1');
  assert.equal(ocean.classroomId, 'ocean');
  assert.equal(ocean.grade, 'KG2');
  assert.equal(honey.curriculumVersion, ocean.curriculumVersion);
  assert.equal(honey.totalDays, 10);
  assert.equal(ocean.totalDays, 10);
  assert.deepEqual(honey.numberIntroDays, [1, 2, 3, 4, 5]);
  assert.deepEqual(ocean.numberIntroDays, [1, 2, 3, 4, 5]);
  assert.deepEqual(honey.skillsPracticeDays, [6, 7, 8, 9, 10]);
  assert.deepEqual(ocean.skillsPracticeDays, [6, 7, 8, 9, 10]);
  assert.equal(HONEY_KG1_MATH_CURRICULUM.isCustomClassroomCurriculum, true);
  assert.equal(OCEAN_KG2_MATH_CURRICULUM.isCustomClassroomCurriculum, true);

  for (let day = 1; day <= 10; day++) {
    const hDay = getMathDayLesson('honey', day);
    const oDay = getMathDayLesson('ocean', day);

    assert.equal(hDay.day, oDay.day);
    assert.equal(hDay.lessonType, oDay.lessonType);
    assert.equal(hDay.isSkillsPracticeDay, oDay.isSkillsPracticeDay);
    assert.equal(hDay.titleAr, oDay.titleAr);
    assert.equal(hDay.subtitleAr, oDay.subtitleAr);
    assert.equal(hDay.targetNumber, oDay.targetNumber);
    assert.equal(hDay.targetArabic, oDay.targetArabic);
    assert.deepEqual(hDay.learnedNumbers, oDay.learnedNumbers);
    assert.equal(hDay.visualCount, oDay.visualCount);
    assert.deepEqual(hDay.writingPractice, oDay.writingPractice);
    assert.deepEqual(hDay.skillsCovered, oDay.skillsCovered);
    assert.deepEqual(hDay.exercises, oDay.exercises);
  }
});

test('2. Days 1-5 enforce target numbers 1..5, writing practice, and strictly cumulative learned number scope', () => {
  for (let day = 1; day <= 5; day++) {
    const lesson = getMathDayLesson('honey', day);
    const expectedScope = Array.from({ length: day }, (_, i) => i + 1);

    assert.equal(lesson.lessonType, 'number_intro');
    assert.equal(lesson.isSkillsPracticeDay, false);
    assert.equal(lesson.targetNumber, day);
    assert.deepEqual(lesson.learnedNumbers, expectedScope);
    assert.equal(lesson.writingPractice.enabled, true);
    assert.equal(lesson.writingPractice.targetNumber, day);
    assert.deepEqual(lesson.writingPractice.traceTargets, [day]);

    const kinds = new Set(lesson.exercises.map((e) => e.kind));
    assert.ok(kinds.has('count_and_choose'));
    assert.ok(kinds.has('choose_target_number'));

    for (const ex of lesson.exercises) {
      assert.ok(
        ex.kind === 'count_and_choose' || ex.kind === 'choose_target_number'
      );
      if (ex.kind === 'count_and_choose') {
        assert.ok(ex.visualCount >= 1 && ex.visualCount <= day);
      } else {
        assert.ok(ex.targetNumber >= 1 && ex.targetNumber <= day);
      }
      assert.ok(ex.correctNumber >= 1 && ex.correctNumber <= day);
      for (const opt of ex.options) {
        assert.ok(
          opt >= 1 && opt <= day,
          `Day ${day} leaked unlearned option ${opt}`
        );
      }
    }
  }
});

test('3. Days 6-10 each include all 4 required skills strictly within 1..5', () => {
  for (let day = 6; day <= 10; day++) {
    const lesson = getMathDayLesson('ocean', day);
    assert.equal(lesson.lessonType, 'skills_practice');
    assert.equal(lesson.isSkillsPracticeDay, true);
    assert.deepEqual(lesson.learnedNumbers, [1, 2, 3, 4, 5]);
    assert.deepEqual(lesson.skillsCovered, [
      'addition_within_5',
      'compare_greater_smaller',
      'ordering_asc_desc',
      'prev_next_number',
    ]);
    assert.equal(lesson.exercises.length, 4);

    const add = lesson.exercises.find((e) => e.kind === 'addition_within_5');
    const cmp = lesson.exercises.find((e) => e.kind === 'compare_greater_smaller');
    const ord = lesson.exercises.find((e) => e.kind === 'ordering_asc_desc');
    const pn = lesson.exercises.find((e) => e.kind === 'prev_next_number');
    assert.ok(add && cmp && ord && pn);

    // 3a. Addition within 1..5
    assert.ok(add.leftCount >= 1 && add.rightCount >= 1);
    assert.equal(add.correctSum, add.leftCount + add.rightCount);
    assert.ok(add.correctSum >= 1 && add.correctSum <= 5);
    assert.ok(add.options.includes(add.correctSum));
    assert.ok(add.options.every((n) => n >= 1 && n <= 5));

    // 3b. Greater and smaller within 1..5
    assert.notEqual(cmp.greaterPair[0], cmp.greaterPair[1]);
    assert.notEqual(cmp.smallerPair[0], cmp.smallerPair[1]);
    assert.equal(cmp.correctGreater, Math.max(...cmp.greaterPair));
    assert.equal(cmp.correctSmaller, Math.min(...cmp.smallerPair));
    assert.ok([...cmp.greaterPair, ...cmp.smallerPair].every((n) => n >= 1 && n <= 5));

    // 3c. Ascending and descending ordering within 1..5
    assert.deepEqual(
      ord.correctAscending,
      [...ord.ascendingItems].sort((a, b) => a - b)
    );
    assert.deepEqual(
      ord.correctDescending,
      [...ord.descendingItems].sort((a, b) => b - a)
    );
    assert.ok([...ord.ascendingItems, ...ord.descendingItems].every((n) => n >= 1 && n <= 5));

    // 3d. Previous and next number within 1..5
    assert.equal(pn.correctPrevious, pn.prevTarget - 1);
    assert.equal(pn.correctNext, pn.nextTarget + 1);
    assert.ok(pn.correctPrevious >= 1 && pn.correctPrevious <= 5);
    assert.ok(pn.correctNext >= 1 && pn.correctNext <= 5);
    assert.ok(pn.prevOptions.includes(pn.correctPrevious));
    assert.ok(pn.nextOptions.includes(pn.correctNext));
    assert.ok([...pn.prevOptions, ...pn.nextOptions].every((n) => n >= 1 && n <= 5));
  }
});

test('4. Client payloads match server keys 1:1 across Days 1-10 for honey/ocean and stay well under 4096 bytes', () => {
  for (let day = 1; day <= 10; day++) {
    const serverKey = getYoungLearnersMathServerKey(day);
    assert.ok(serverKey);

    for (const classroomId of ['honey', 'ocean'] as const) {
      const lesson = getMathDayLesson(classroomId, day);
      const answer = buildValidMathAnswerFromLesson(lesson);
      const serializedRequest = JSON.stringify({
        day,
        subjectId: 'math',
        answer,
      });

      assert.ok(
        serializedRequest.length < 4096,
        `Day ${day} payload exceeded 4096 bytes: ${serializedRequest.length}`
      );
      assert.ok(
        serializedRequest.length < 1024,
        `Day ${day} payload unexpectedly large: ${serializedRequest.length}`
      );

      const res = verifyAutoGradedAnswer(day, 'math', answer, { classroomId });
      assert.equal(res.valid, true, `Day ${day} (${classroomId}) invalid`);
      if (res.valid) {
        assert.equal(res.correct, true, `Day ${day} (${classroomId}) marked wrong`);
        assert.equal(res.badgeName, 'عبقري الأرقام');
      }
    }
  }
});

test('5. Server rejects unlearned numbers, missing/duplicate exercises, bad ordering/prev-next/forged fields, and evaluates wrong answers without stars', () => {
  // 5a. Day 1: unlearned number (2) rejected as invalid (out of learned range [1])
  const day1Unlearned = buildValidMathAnswerFromLesson(getMathDayLesson('honey', 1));
  if (day1Unlearned.exercises[0].kind === 'count_and_choose') {
    day1Unlearned.exercises[0].selectedNumber = 2;
  }
  const day1UnlearnedRes = verifyAutoGradedAnswer(1, 'math', day1Unlearned, {
    classroomId: 'honey',
  });
  assert.equal(day1UnlearnedRes.valid, false);

  // 5b. Day 3: unlearned number (5) rejected
  const day3Unlearned = buildValidMathAnswerFromLesson(getMathDayLesson('ocean', 3));
  if (day3Unlearned.exercises[1].kind === 'choose_target_number') {
    day3Unlearned.exercises[1].selectedNumber = 5;
  }
  assert.equal(
    verifyAutoGradedAnswer(3, 'math', day3Unlearned, { classroomId: 'ocean' }).valid,
    false
  );

  // 5c. Legacy single { number } payload rejected for honey and ocean
  assert.equal(
    verifyAutoGradedAnswer(1, 'math', { number: 2 }, { classroomId: 'honey' }).valid,
    false
  );
  assert.equal(
    verifyAutoGradedAnswer(1, 'math', { number: 2 }, { classroomId: 'ocean' }).valid,
    false
  );

  // 5d. Missing exercise on Day 6 rejected
  const day6Missing = buildValidMathAnswerFromLesson(getMathDayLesson('honey', 6));
  day6Missing.exercises.pop();
  assert.equal(
    verifyAutoGradedAnswer(6, 'math', day6Missing, { classroomId: 'honey' }).valid,
    false
  );

  // 5e. Duplicate exercise ID on Day 6 rejected
  const day6Dup = buildValidMathAnswerFromLesson(getMathDayLesson('ocean', 6));
  day6Dup.exercises[3] = structuredClone(day6Dup.exercises[0]);
  assert.equal(
    verifyAutoGradedAnswer(6, 'math', day6Dup, { classroomId: 'ocean' }).valid,
    false
  );

  // 5f. Extra/forged keys at top level or exercise level rejected
  const forgedTop = {
    ...buildValidMathAnswerFromLesson(getMathDayLesson('honey', 2)),
    stars: 99,
  };
  assert.equal(
    verifyAutoGradedAnswer(2, 'math', forgedTop, { classroomId: 'honey' }).valid,
    false
  );

  // 5g. Duplicate number inside ordering array rejected (valid: false) even if earlier exercise is wrong
  const day7TamperedOrder = buildValidMathAnswerFromLesson(getMathDayLesson('ocean', 7));
  if (day7TamperedOrder.exercises[0].kind === 'addition_within_5') {
    day7TamperedOrder.exercises[0].selectedNumber = 2; // valid-range wrong sum
  }
  if (day7TamperedOrder.exercises[2].kind === 'ordering_asc_desc') {
    day7TamperedOrder.exercises[2].ascending = [1, 1, 4]; // duplicate item
  }
  assert.equal(
    verifyAutoGradedAnswer(7, 'math', day7TamperedOrder, { classroomId: 'ocean' }).valid,
    false
  );

  // 5h. Wrong ordering (valid numbers, wrong order) => valid: true, correct: false
  const day8WrongOrder = buildValidMathAnswerFromLesson(getMathDayLesson('honey', 8));
  if (day8WrongOrder.exercises[2].kind === 'ordering_asc_desc') {
    day8WrongOrder.exercises[2].ascending = [5, 3, 2]; // descending order in ascending slot
  }
  const wrongOrderRes = verifyAutoGradedAnswer(8, 'math', day8WrongOrder, {
    classroomId: 'honey',
  });
  assert.equal(wrongOrderRes.valid, true);
  if (wrongOrderRes.valid) {
    assert.equal(wrongOrderRes.correct, false);
  }

  // 5i. Wrong prev/next within options => valid: true, correct: false
  const day9WrongPrev = buildValidMathAnswerFromLesson(getMathDayLesson('ocean', 9));
  if (day9WrongPrev.exercises[3].kind === 'prev_next_number') {
    day9WrongPrev.exercises[3].previousNumber = 3; // instead of 4
  }
  const wrongPrevRes = verifyAutoGradedAnswer(9, 'math', day9WrongPrev, {
    classroomId: 'ocean',
  });
  assert.equal(wrongPrevRes.valid, true);
  if (wrongPrevRes.valid) {
    assert.equal(wrongPrevRes.correct, false);
  }
});

test('6. fun and train (KG3) stay completely isolated on legacy TEN_DAY_CURRICULUM math in both client and server', () => {
  assert.equal(TEN_DAY_CURRICULUM[0].math.targetNumber, 2);
  assert.equal(TEN_DAY_CURRICULUM[1].math.targetNumber, 4);

  for (const clsId of ['fun', 'train'] as const) {
    const cur = getMathCurriculumForClassroom(clsId);
    assert.equal(cur.isCustomClassroomCurriculum, false);
    assert.equal(cur.curriculumVersion, 'legacy_v1');
    assert.equal(cur.days[1].targetNumber, 2);
    assert.equal(cur.days[2].targetNumber, 4);

    // Server legacy validation still accepts legacy { number } for fun/train
    const day1Ok = verifyAutoGradedAnswer(1, 'math', { number: 2 }, { classroomId: clsId });
    assert.equal(day1Ok.valid, true);
    if (day1Ok.valid) assert.equal(day1Ok.correct, true);

    const day7Ok = verifyAutoGradedAnswer(7, 'math', { number: 2 }, { classroomId: clsId });
    assert.equal(day7Ok.valid, true);
    if (day7Ok.valid) assert.equal(day7Ok.correct, true);

    // Young learners structured payload is rejected on fun/train
    const youngPayload = buildValidMathAnswerFromLesson(getMathDayLesson('honey', 1));
    assert.equal(
      verifyAutoGradedAnswer(1, 'math', youngPayload, { classroomId: clsId }).valid,
      false
    );
  }
});

test('7. tasks-submit preserves old Firestore records, prevents duplicate stars via awardedTier, and rejects classroom spoofing', async () => {
  const fake = createFakeDb({
    users: {
      uid_honey: {
        role: 'student',
        active: true,
        studentId: '1001',
        classroomId: 'honey',
      },
      uid_ocean: {
        role: 'student',
        active: true,
        studentId: '2001',
        classroomId: 'ocean',
      },
      uid_fun: {
        role: 'student',
        active: true,
        studentId: '3001',
        classroomId: 'fun',
      },
    },
    students: {
      '1001': {
        id: '1001',
        authUid: 'uid_honey',
        classroomId: 'honey',
        stars: 10,
        badges: ['وسام البداية'],
      },
      '2001': {
        id: '2001',
        authUid: 'uid_ocean',
        classroomId: 'ocean',
        stars: 8,
        badges: [],
      },
      '3001': {
        id: '3001',
        authUid: 'uid_fun',
        classroomId: 'fun',
        stars: 6,
        badges: [],
      },
    },
    submissions: {
      // Pre-existing Day 6 completion from before the curriculum upgrade
      '1001_6_math': {
        studentId: '1001',
        authUid: 'uid_honey',
        classroomId: 'honey',
        day: 6,
        subjectId: 'math',
        status: 'auto_approved',
        score: 100,
        awardedTier: 2,
      },
    },
  });

  const honeyHandler = createTasksSubmitHandler({
    verifyBearerToken: async () =>
      ({
        uid: 'uid_honey',
        role: 'student',
        studentId: '1001',
        classroomId: 'honey',
      }) as never,
    getAdminDb: () => fake.db,
  });

  const oceanHandler = createTasksSubmitHandler({
    verifyBearerToken: async () =>
      ({
        uid: 'uid_ocean',
        role: 'student',
        studentId: '2001',
        classroomId: 'ocean',
      }) as never,
    getAdminDb: () => fake.db,
  });

  const funHandler = createTasksSubmitHandler({
    verifyBearerToken: async () =>
      ({
        uid: 'uid_fun',
        role: 'student',
        studentId: '3001',
        classroomId: 'fun',
      }) as never,
    getAdminDb: () => fake.db,
  });

  // 7a. Classroom spoofing in body rejected with 403
  const spoofRes = await honeyHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        classroomId: 'fun',
        subjectId: 'math',
        answer: { number: 2 },
      }),
    })
  );
  assert.equal(spoofRes.status, 403);

  // 7b. Re-submitting already completed Day 6 in honey gives 0 extra stars and keeps stars at 10
  const replayDay6Res = await honeyHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 6,
        subjectId: 'math',
        answer: buildValidMathAnswerFromLesson(getMathDayLesson('honey', 6)),
      }),
    })
  );
  assert.equal(replayDay6Res.status, 200);
  const replayDay6Json = (await replayDay6Res.json()) as Record<string, unknown>;
  assert.equal(replayDay6Json.approved, true);
  assert.equal(replayDay6Json.starsAwarded, 0);
  assert.equal(replayDay6Json.alreadyCompleted, true);
  assert.equal(replayDay6Json.totalStars, 10);

  // 7c. First completion of Day 2 in honey awards +2 stars once, second awards 0
  const honeyDay2Body = JSON.stringify({
    day: 2,
    subjectId: 'math',
    answer: buildValidMathAnswerFromLesson(getMathDayLesson('honey', 2)),
  });
  const honeyDay2First = await honeyHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: honeyDay2Body,
    })
  );
  assert.equal(honeyDay2First.status, 200);
  const honeyDay2Json1 = (await honeyDay2First.json()) as Record<string, unknown>;
  assert.equal(honeyDay2Json1.approved, true);
  assert.equal(honeyDay2Json1.starsAwarded, 2);
  assert.equal(honeyDay2Json1.totalStars, 12);

  const honeyDay2Second = await honeyHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: honeyDay2Body,
    })
  );
  assert.equal(honeyDay2Second.status, 200);
  const honeyDay2Json2 = (await honeyDay2Second.json()) as Record<string, unknown>;
  assert.equal(honeyDay2Json2.starsAwarded, 0);
  assert.equal(honeyDay2Json2.alreadyCompleted, true);
  assert.equal(honeyDay2Json2.totalStars, 12);

  // 7d. First completion of Day 10 in ocean awards +2 stars
  const oceanDay10Res = await oceanHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 10,
        subjectId: 'math',
        answer: buildValidMathAnswerFromLesson(getMathDayLesson('ocean', 10)),
      }),
    })
  );
  assert.equal(oceanDay10Res.status, 200);
  const oceanDay10Json = (await oceanDay10Res.json()) as Record<string, unknown>;
  assert.equal(oceanDay10Json.approved, true);
  assert.equal(oceanDay10Json.starsAwarded, 2);
  assert.equal(oceanDay10Json.totalStars, 10);

  // 7e. Wrong answer in ocean awards 0 stars and does not create completion
  const wrongOceanDay4 = buildValidMathAnswerFromLesson(getMathDayLesson('ocean', 4));
  if (wrongOceanDay4.exercises[0].kind === 'count_and_choose') {
    wrongOceanDay4.exercises[0].selectedNumber = 2; // valid learned option [2,3,4], wrong count
  }
  const oceanWrongRes = await oceanHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 4,
        subjectId: 'math',
        answer: wrongOceanDay4,
      }),
    })
  );
  assert.equal(oceanWrongRes.status, 200);
  const oceanWrongJson = (await oceanWrongRes.json()) as Record<string, unknown>;
  assert.equal(oceanWrongJson.approved, false);
  assert.equal(oceanWrongJson.starsAwarded, 0);
  assert.equal(fake.store.submissions['2001_4_math'], undefined);

  // 7f. fun student still passes legacy Day 1 ({ number: 2 }) and gets +2 stars
  const funDay1Res = await funHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        subjectId: 'math',
        answer: { number: 2 },
      }),
    })
  );
  assert.equal(funDay1Res.status, 200);
  const funDay1Json = (await funDay1Res.json()) as Record<string, unknown>;
  assert.equal(funDay1Json.approved, true);
  assert.equal(funDay1Json.starsAwarded, 2);
  assert.equal(funDay1Json.totalStars, 8);
});
