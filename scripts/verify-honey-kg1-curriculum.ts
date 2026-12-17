import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  HONEY_KG1_ENGLISH_CURRICULUM,
  TEN_DAY_CURRICULUM,
  createClassroomEnglishCurriculum,
  getEnglishCurriculumForClassroom,
  getEnglishDayLesson,
} from '../src/data/academyData.ts';
import {
  getHoneyEnglishServerKey,
  verifyAutoGradedAnswer,
} from '../netlify/functions/_shared/curriculumKey.ts';
import { createTasksSubmitHandler } from '../netlify/functions/tasks-submit.ts';
import type {
  HoneyEnglishExerciseSubmission,
  HoneyEnglishStructuredAnswer,
} from '../src/types/academy.ts';

const EXPECTED_HONEY_DAYS_1_TO_7 = [
  { day: 1, letter: 'A', lowercase: 'a', word: 'Apple' },
  { day: 2, letter: 'B', lowercase: 'b', word: 'Banana' },
  { day: 3, letter: 'C', lowercase: 'c', word: 'Cat' },
  { day: 4, letter: 'D', lowercase: 'd', word: 'Dog' },
  { day: 5, letter: 'E', lowercase: 'e', word: 'Ear' },
  { day: 6, letter: 'F', lowercase: 'f', word: 'Fan' },
  { day: 7, letter: 'G', lowercase: 'g', word: 'Goat' },
] as const;

function buildValidStructuredAnswerForDay(day: number): HoneyEnglishStructuredAnswer {
  const lesson = getEnglishDayLesson('honey', day);
  const exercises: HoneyEnglishExerciseSubmission[] = lesson.exercises.map((ex) => {
    if (ex.kind === 'match_uppercase_lowercase') {
      return {
        id: ex.id,
        kind: 'match_uppercase_lowercase',
        pairs: (ex.matchPairs ?? []).map((p) => ({
          uppercase: p.uppercase,
          lowercase: p.lowercase,
        })),
      };
    }
    if (ex.kind === 'pick_word_by_letter') {
      return {
        id: ex.id,
        kind: 'pick_word_by_letter',
        targetLetter: ex.targetLetter,
        selectedWord: ex.correctWord!,
      };
    }
    return {
      id: ex.id,
      kind: 'distinguish_case',
      targetLetter: ex.targetLetter,
      expectedCase: ex.expectedCase!,
      selectedChar: ex.correctChar!,
    };
  });

  return {
    mode: 'honey_kg1_v1',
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
        get: (ref: ReturnType<typeof makeRef>) => Promise<{ exists: boolean; data: () => Record<string, unknown> | undefined }>;
        set: (ref: ReturnType<typeof makeRef>, data: Record<string, unknown>, opts?: { merge?: boolean }) => void;
        update: (ref: ReturnType<typeof makeRef>, data: Record<string, unknown>) => void;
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

test('1. Honey KG1 receives A/a Apple through G/g Goat in Days 1-7 with existing image assets', () => {
  const honey = getEnglishCurriculumForClassroom('honey');
  assert.equal(honey.classroomId, 'honey');
  assert.equal(honey.grade, 'KG1');
  assert.equal(honey.isCustomClassroomCurriculum, true);
  assert.equal(honey.totalNewLetters, 7);
  assert.equal(honey.totalDays, 10);
  assert.deepEqual(honey.reviewDays, [8, 9, 10]);

  for (const exp of EXPECTED_HONEY_DAYS_1_TO_7) {
    const lesson = getEnglishDayLesson('honey', exp.day);
    assert.equal(lesson.lessonType, 'new_letter');
    assert.equal(lesson.isReviewDay, false);
    assert.ok(lesson.targetItem);
    assert.equal(lesson.targetItem.letter, exp.letter);
    assert.equal(lesson.targetItem.lowercase, exp.lowercase);
    assert.equal(lesson.targetItem.word, exp.word);
    assert.equal(lesson.writingPractice.enabled, true);
    assert.deepEqual(lesson.writingPractice.uppercaseTargets, [exp.letter]);
    assert.deepEqual(lesson.writingPractice.lowercaseTargets, [exp.lowercase]);
    assert.ok(lesson.audioKeys.letterAudioKey.includes('honey_kg1_letter_'));
    assert.ok(lesson.audioKeys.wordAudioKey.includes('honey_kg1_word_'));

    // Temporary image asset exists on disk
    assert.ok(lesson.targetItem.imageUrl.startsWith('/assets/english/honey/'));
    const diskPath = path.resolve(
      process.cwd(),
      'public',
      lesson.targetItem.imageUrl.replace(/^\/+/, '')
    );
    assert.equal(fs.existsSync(diskPath), true, `Missing asset on disk: ${diskPath}`);

    // Gradual integration check: activeItems never introduce future letters
    assert.equal(lesson.previousItems.length, exp.day - 1);
    assert.equal(lesson.activeItems.length, exp.day);
    if (exp.day >= 2) {
      const kinds = new Set(lesson.exercises.map((e) => e.kind));
      assert.ok(kinds.has('match_uppercase_lowercase'));
      assert.ok(kinds.has('pick_word_by_letter'));
      assert.ok(kinds.has('distinguish_case'));
    }
  }
});

test('2. Honey KG1 Days 8-10 are comprehensive reviews of A-G only with zero new letters', () => {
  const allowedLetters = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  const allowedWords = new Set(['Apple', 'Banana', 'Cat', 'Dog', 'Ear', 'Fan', 'Goat']);

  for (const day of [8, 9, 10]) {
    const lesson = getEnglishDayLesson('honey', day);
    assert.equal(lesson.lessonType, 'review');
    assert.equal(lesson.isReviewDay, true);
    assert.equal(lesson.targetItem, undefined);
    assert.ok(lesson.activeItems.length >= 3);

    for (const item of lesson.activeItems) {
      assert.ok(allowedLetters.has(item.letter), `Unexpected letter in honey review day ${day}: ${item.letter}`);
      assert.ok(allowedWords.has(item.word), `Unexpected word in honey review day ${day}: ${item.word}`);
    }

    for (const ex of lesson.exercises) {
      assert.ok(allowedLetters.has(ex.targetLetter));
      if (ex.wordOptions) {
        for (const opt of ex.wordOptions) {
          assert.ok(allowedWords.has(opt.word));
        }
      }
      if (ex.matchPairs) {
        for (const p of ex.matchPairs) {
          assert.ok(allowedLetters.has(p.uppercase));
          assert.equal(p.lowercase, p.uppercase.toLowerCase());
        }
      }
    }
  }
});

test('3. Fun and train classrooms keep previous curriculum unchanged while ocean uses its custom KG2 curriculum', () => {
  assert.equal(HONEY_KG1_ENGLISH_CURRICULUM.items.length, 7);
  assert.equal(TEN_DAY_CURRICULUM.length, 10);
  assert.equal(TEN_DAY_CURRICULUM[1].english.word, 'Bee');
  assert.equal(TEN_DAY_CURRICULUM[3].english.word, 'Duck');
  assert.equal(TEN_DAY_CURRICULUM[7].english.letter, 'H');

  for (const clsId of ['fun', 'train'] as const) {
    const cur = getEnglishCurriculumForClassroom(clsId);
    assert.equal(cur.isCustomClassroomCurriculum, false);
    assert.equal(cur.totalNewLetters, 10);
    assert.equal(cur.days[2].targetItem?.word, 'Bee');
    assert.equal(cur.days[4].targetItem?.word, 'Duck');
    assert.equal(cur.days[8].targetItem?.letter, 'H');
    assert.equal(cur.days[10].targetItem?.word, 'Joy');
  }

  // Template extensibility smoke check for future ocean KG2 with different letter count (e.g. 8 letters)
  const sampleOceanTemplate = createClassroomEnglishCurriculum({
    classroomId: 'ocean',
    grade: 'KG2',
    curriculumVersion: 'ocean_kg2_sample',
    items: [
      { letter: 'A', lowercase: 'a', word: 'Anchor', arabicMeaning: 'مرساة', imageUrl: '/sample/a.svg', imageAlt: 'Anchor', isTemporaryAsset: true },
      { letter: 'B', lowercase: 'b', word: 'Boat', arabicMeaning: 'قارب', imageUrl: '/sample/b.svg', imageAlt: 'Boat', isTemporaryAsset: true },
    ],
    totalDays: 3,
    reviewPlans: [
      {
        day: 3,
        titleAr: 'مراجعة المحيط',
        subtitleAr: 'مراجعة A-B',
        scopeLetters: ['A', 'B'],
        focusWordLetter: 'B',
        caseCheck: { letter: 'A', expectedCase: 'small' },
      },
    ],
  });
  assert.equal(sampleOceanTemplate.totalNewLetters, 2);
  assert.equal(sampleOceanTemplate.days[2].targetItem?.word, 'Boat');
  assert.equal(sampleOceanTemplate.days[3].isReviewDay, true);
});

test('4. Server curriculum keys match honey KG1 Days 1-10 and strictly enforce classroomId isolation', () => {
  for (const exp of EXPECTED_HONEY_DAYS_1_TO_7) {
    const serverKey = getHoneyEnglishServerKey(exp.day);
    assert.ok(serverKey);
    assert.equal(serverKey.isReviewDay, false);
    assert.equal(serverKey.targetLetter, exp.letter);
    assert.equal(serverKey.targetLowercase, exp.lowercase);
    assert.equal(serverKey.targetWord, exp.word);

    const payload = buildValidStructuredAnswerForDay(exp.day);
    const res = verifyAutoGradedAnswer(exp.day, 'english', payload, {
      classroomId: 'honey',
    });
    assert.equal(res.valid, true);
    if (res.valid) {
      assert.equal(res.correct, true);
      assert.equal(res.badgeName, 'نجم الإنجليزية');
    }
  }

  for (const reviewDay of [8, 9, 10]) {
    const serverKey = getHoneyEnglishServerKey(reviewDay);
    assert.ok(serverKey);
    assert.equal(serverKey.isReviewDay, true);

    const payload = buildValidStructuredAnswerForDay(reviewDay);
    const res = verifyAutoGradedAnswer(reviewDay, 'english', payload, {
      classroomId: 'honey',
    });
    assert.equal(res.valid, true);
    if (res.valid) {
      assert.equal(res.correct, true);
    }

    // Legacy H/I/J letters must be rejected for honey review days
    const legacyLetter = reviewDay === 8 ? 'H' : reviewDay === 9 ? 'I' : 'J';
    const rejected = verifyAutoGradedAnswer(reviewDay, 'english', { letter: legacyLetter }, {
      classroomId: 'honey',
    });
    assert.equal(rejected.valid, false);
  }

  // Case sensitivity & anti-cheat checks on server
  const day2WrongCase = buildValidStructuredAnswerForDay(2);
  const caseEx = day2WrongCase.exercises.find((e) => e.kind === 'distinguish_case')!;
  if (caseEx.kind === 'distinguish_case') {
    caseEx.selectedChar = 'B'; // uppercase when 'b' (small) is required
  }
  const caseRes = verifyAutoGradedAnswer(2, 'english', day2WrongCase, {
    classroomId: 'honey',
  });
  assert.equal(caseRes.valid, true);
  if (caseRes.valid) {
    assert.equal(caseRes.correct, false);
  }

  const day2MismatchedPair = buildValidStructuredAnswerForDay(2);
  const matchEx = day2MismatchedPair.exercises.find(
    (e) => e.kind === 'match_uppercase_lowercase'
  )!;
  if (matchEx.kind === 'match_uppercase_lowercase') {
    matchEx.pairs = [
      { uppercase: 'A', lowercase: 'b' },
      { uppercase: 'B', lowercase: 'a' },
    ];
  }
  const pairRes = verifyAutoGradedAnswer(2, 'english', day2MismatchedPair, {
    classroomId: 'honey',
  });
  assert.equal(pairRes.valid, true);
  if (pairRes.valid) {
    assert.equal(pairRes.correct, false);
  }

  // Out-of-scope word from legacy curriculum ('Bee') rejected for honey Day 2
  const day2FakeWord = buildValidStructuredAnswerForDay(2);
  const wordEx = day2FakeWord.exercises.find((e) => e.kind === 'pick_word_by_letter')!;
  if (wordEx.kind === 'pick_word_by_letter') {
    wordEx.selectedWord = 'Bee';
  }
  const fakeWordRes = verifyAutoGradedAnswer(2, 'english', day2FakeWord, {
    classroomId: 'honey',
  });
  assert.equal(fakeWordRes.valid, false);

  // Fun and train classrooms keep legacy server validation untouched
  for (const clsId of ['fun', 'train'] as const) {
    const legacyDay8 = verifyAutoGradedAnswer(8, 'english', { letter: 'H' }, {
      classroomId: clsId,
    });
    assert.equal(legacyDay8.valid, true);
    if (legacyDay8.valid) assert.equal(legacyDay8.correct, true);
  }
});

test('5. tasks-submit verifies trusted session classroomId, rejects tampering, and preserves old submissions and stars', async () => {
  const fake = createFakeDb({
    users: {
      uid_honey: {
        role: 'student',
        active: true,
        studentId: '1001',
        classroomId: 'honey',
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
      '3001': {
        id: '3001',
        authUid: 'uid_fun',
        classroomId: 'fun',
        stars: 5,
        badges: [],
      },
    },
    submissions: {
      // Existing pre-upgrade Day 8 completion in honey: must preserve awardedTier=2 and stars
      '1001_8_english': {
        studentId: '1001',
        authUid: 'uid_honey',
        classroomId: 'honey',
        day: 8,
        subjectId: 'english',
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

  // 5a. Reject spoofed classroomId in request body
  const spoofReq = new Request('https://example.test/api/tasks-submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      day: 2,
      classroomId: 'ocean',
      subjectId: 'english',
      answer: { letter: 'B' },
    }),
  });
  const spoofRes = await honeyHandler(spoofReq);
  assert.equal(spoofRes.status, 403);

  // 5b. Reject client-forged pass flags
  const forgedReq = new Request('https://example.test/api/tasks-submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      day: 2,
      subjectId: 'english',
      approved: true,
      answer: buildValidStructuredAnswerForDay(2),
    }),
  });
  const forgedRes = await honeyHandler(forgedReq);
  assert.equal(forgedRes.status, 400);

  // 5c. Valid honey Day 2 structured submission grants +2 stars
  const okReq = new Request('https://example.test/api/tasks-submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      day: 2,
      subjectId: 'english',
      answer: buildValidStructuredAnswerForDay(2),
    }),
  });
  const okRes = await honeyHandler(okReq);
  assert.equal(okRes.status, 200);
  const okJson = (await okRes.json()) as Record<string, unknown>;
  assert.equal(okJson.approved, true);
  assert.equal(okJson.starsAwarded, 2);
  assert.equal(okJson.totalStars, 12);

  // 5d. Re-submitting an already completed old submission (Day 8) awards 0 extra stars and preserves stars
  const replayReq = new Request('https://example.test/api/tasks-submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      day: 8,
      subjectId: 'english',
      answer: buildValidStructuredAnswerForDay(8),
    }),
  });
  const replayRes = await honeyHandler(replayReq);
  assert.equal(replayRes.status, 200);
  const replayJson = (await replayRes.json()) as Record<string, unknown>;
  assert.equal(replayJson.approved, true);
  assert.equal(replayJson.starsAwarded, 0);
  assert.equal(replayJson.alreadyCompleted, true);
  assert.equal(replayJson.totalStars, 12);

  // 5e. Fun (KG3) student still uses legacy Day 8 ('H') smoothly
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
  const funReq = new Request('https://example.test/api/tasks-submit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      day: 8,
      subjectId: 'english',
      answer: { letter: 'H' },
    }),
  });
  const funRes = await funHandler(funReq);
  assert.equal(funRes.status, 200);
  const funJson = (await funRes.json()) as Record<string, unknown>;
  assert.equal(funJson.approved, true);
  assert.equal(funJson.starsAwarded, 2);
  assert.equal(funJson.totalStars, 7);
});
