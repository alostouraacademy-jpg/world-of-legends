import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTasksSubmitHandler } from '../netlify/functions/tasks-submit.ts';
import { getEnglishDayLesson } from '../src/data/academyData.ts';
import {
  buildStudentRecordFromFirestore,
  mapSubmissionDocToTaskProgress,
} from '../src/services/studentFirestoreService.ts';
import {
  computeClassroomReportSummary,
  extractSubmissionReviewHistory,
} from '../src/services/staffFirestoreService.ts';
import { HoneyEnglishLessonView } from '../src/components/HoneyEnglishLessonView.tsx';
import { OceanEnglishLessonView } from '../src/components/OceanEnglishLessonView.tsx';
import type {
  ClassroomId,
  HoneyEnglishStructuredAnswer,
  OceanEnglishStructuredAnswer,
  StudentRecord,
} from '../src/types/academy.ts';

type StoreDoc = Record<string, unknown>;

function createFakeAdminDb(initialDocs: Record<string, StoreDoc>) {
  const docs = new Map<string, StoreDoc>();
  for (const [k, v] of Object.entries(initialDocs)) {
    docs.set(k, { ...v });
  }

  const makeRef = (collectionName: string, docId: string) => {
    const key = `${collectionName}/${docId}`;
    return {
      key,
      async get() {
        const data = docs.get(key);
        return {
          exists: Boolean(data),
          data: () => (data ? { ...data } : undefined),
        };
      },
    };
  };

  const db = {
    collection(collectionName: string) {
      return {
        doc(docId: string) {
          return makeRef(collectionName, docId);
        },
      };
    },
    async runTransaction<T>(fn: (tx: {
      get: (ref: ReturnType<typeof makeRef>) => Promise<{
        exists: boolean;
        data: () => StoreDoc | undefined;
      }>;
      set: (
        ref: ReturnType<typeof makeRef>,
        value: StoreDoc,
        options?: { merge?: boolean }
      ) => void;
      update: (ref: ReturnType<typeof makeRef>, patch: StoreDoc) => void;
    }) => Promise<T>): Promise<T> {
      const tx = {
        get: (ref: ReturnType<typeof makeRef>) => ref.get(),
        set: (
          ref: ReturnType<typeof makeRef>,
          value: StoreDoc,
          options?: { merge?: boolean }
        ) => {
          const prev = options?.merge ? docs.get(ref.key) ?? {} : {};
          const normalized: StoreDoc = {};
          for (const [k, v] of Object.entries(value)) {
            normalized[k] =
              v && typeof v === 'object' && v.constructor?.name === 'ServerTimestampTransform'
                ? '2026-12-20T12:00:00.000Z'
                : v;
          }
          docs.set(ref.key, { ...prev, ...normalized });
        },
        update: (ref: ReturnType<typeof makeRef>, patch: StoreDoc) => {
          const prev = docs.get(ref.key);
          if (!prev) throw new Error(`Missing doc ${ref.key}`);
          docs.set(ref.key, { ...prev, ...patch });
        },
      };
      return fn(tx);
    },
  };

  return { db, docs };
}

function buildValidAnswer(
  classroomId: 'honey' | 'ocean',
  day: number
): HoneyEnglishStructuredAnswer | OceanEnglishStructuredAnswer {
  const lesson = getEnglishDayLesson(classroomId, day);
  return {
    mode: classroomId === 'honey' ? 'honey_kg1_v1' : 'ocean_kg2_v1',
    exercises: lesson.exercises.map((ex) => {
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
          selectedWord: ex.correctWord ?? '',
        };
      }
      return {
        id: ex.id,
        kind: 'distinguish_case',
        targetLetter: ex.targetLetter,
        expectedCase: ex.expectedCase ?? 'small',
        selectedChar: ex.correctChar ?? '',
      };
    }),
  };
}

function buildWrongAnswer(
  classroomId: 'honey' | 'ocean',
  day: number
): HoneyEnglishStructuredAnswer | OceanEnglishStructuredAnswer {
  const valid = buildValidAnswer(classroomId, day);
  const exercises = valid.exercises.map((ex, idx) => {
    if (idx === 0 && ex.kind === 'distinguish_case') {
      return {
        ...ex,
        selectedChar:
          ex.expectedCase === 'small'
            ? ex.targetLetter.toUpperCase()
            : ex.targetLetter.toLowerCase(),
      };
    }
    if (ex.kind === 'pick_word_by_letter') {
      const lesson = getEnglishDayLesson(classroomId, day);
      const source = lesson.exercises.find((e) => e.id === ex.id);
      const wrongOpt = source?.wordOptions?.find(
        (w) => w.word !== source.correctWord
      );
      if (wrongOpt) {
        return { ...ex, selectedWord: wrongOpt.word };
      }
    }
    return ex;
  });
  return { mode: valid.mode, exercises } as
    | HoneyEnglishStructuredAnswer
    | OceanEnglishStructuredAnswer;
}

function makeStudentSession(classroomId: ClassroomId, studentId: string, uid: string) {
  return {
    uid,
    role: 'student' as const,
    studentId,
    classroomId,
  };
}

function buildRequest(body: Record<string, unknown>) {
  return new Request('https://example.test/api/tasks-submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function listSubmissionDocsForStudent(
  docs: Map<string, StoreDoc>,
  studentId: string
): StoreDoc[] {
  const out: StoreDoc[] = [];
  for (const [k, v] of docs.entries()) {
    if (k.startsWith(`submissions/${studentId}_`)) {
      out.push(v);
    }
  }
  return out;
}

function makeEmptyStudentRecord(
  classroomId: 'honey' | 'ocean',
  studentId: string,
  currentDay = 1
): StudentRecord {
  const days: StudentRecord['days'] = {};
  for (let d = 1; d <= 10; d++) {
    days[d] = {
      quran: { status: 'not_started' },
      noor: { status: 'not_started' },
      english: { status: 'not_started' },
      math: { status: 'not_started' },
      spelling: { status: 'not_started' },
    };
  }
  return {
    id: studentId,
    name: classroomId === 'honey' ? 'طالبة العسل' : 'طالبة المحيط',
    classroomId,
    stars: 0,
    badges: [],
    currentDay,
    avatar: {
      gender: 'girl',
      outfitColor: '#0EA5E9',
      hairColor: '#3B2820',
      headwearColor: '#FDE68A',
      backpackColor: '#0284C7',
    },
    days,
  };
}

test('Honey KG1: Day 1 & Day 2 auto-grade, retry idempotency, wrong answer, reload persistence, and teacher view', async () => {
  const uid = 'uid_honey_1';
  const studentId = '1001';
  const { db, docs } = createFakeAdminDb({
    'academySettings/academy': { openedDays: [1, 2] },
    [`users/${uid}`]: {
      role: 'student',
      active: true,
      studentId,
      classroomId: 'honey',
    },
    [`students/${studentId}`]: {
      id: studentId,
      authUid: uid,
      name: 'سارة العسل',
      classroomId: 'honey',
      stars: 0,
      badges: [],
      currentDay: 1,
    },
  });

  const handler = createTasksSubmitHandler({
    verifyBearerToken: (async () =>
      makeStudentSession('honey', studentId, uid)) as never,
    getAdminDb: () => db as never,
  });

  // 1) Wrong answer must NOT approve, grant stars, or write submission
  const wrongRes = await handler(
    buildRequest({
      day: 1,
      subjectId: 'english',
      answer: buildWrongAnswer('honey', 1),
    })
  );
  assert.equal(wrongRes.status, 200);
  const wrongJson = (await wrongRes.json()) as Record<string, unknown>;
  assert.equal(wrongJson.approved, false);
  assert.equal(wrongJson.starsAwarded, 0);
  assert.equal(docs.has(`submissions/${studentId}_1_english`), false);
  assert.equal(docs.get(`students/${studentId}`)?.stars, 0);

  // 2) Correct Day 1 answer approves and grants +2 stars
  const okRes = await handler(
    buildRequest({
      day: 1,
      subjectId: 'english',
      answer: buildValidAnswer('honey', 1),
    })
  );
  assert.equal(okRes.status, 200);
  const okJson = (await okRes.json()) as Record<string, unknown>;
  assert.equal(okJson.approved, true);
  assert.equal(okJson.status, 'auto_approved');
  assert.equal(okJson.starsAwarded, 2);
  assert.equal(okJson.totalStars, 2);
  assert.equal(okJson.alreadyCompleted, false);

  const subDoc1 = docs.get(`submissions/${studentId}_1_english`);
  assert.ok(subDoc1);
  assert.equal(subDoc1.status, 'auto_approved');
  assert.equal(subDoc1.score, 100);
  assert.equal(subDoc1.awardedTier, 2);
  assert.equal(subDoc1.authUid, uid);
  assert.equal(subDoc1.classroomId, 'honey');

  // 3) Retry Day 1 must NOT duplicate stars
  const retryRes = await handler(
    buildRequest({
      day: 1,
      subjectId: 'english',
      answer: buildValidAnswer('honey', 1),
    })
  );
  assert.equal(retryRes.status, 200);
  const retryJson = (await retryRes.json()) as Record<string, unknown>;
  assert.equal(retryJson.approved, true);
  assert.equal(retryJson.status, 'auto_approved');
  assert.equal(retryJson.starsAwarded, 0);
  assert.equal(retryJson.totalStars, 2);
  assert.equal(retryJson.alreadyCompleted, true);

  // 4) Day override simulation: student currentDay is still 1 in DB, submits Day 2 directly
  const day2Res = await handler(
    buildRequest({
      day: 2,
      subjectId: 'english',
      answer: buildValidAnswer('honey', 2),
    })
  );
  assert.equal(day2Res.status, 200);
  const day2Json = (await day2Res.json()) as Record<string, unknown>;
  assert.equal(day2Json.approved, true);
  assert.equal(day2Json.status, 'auto_approved');
  assert.equal(day2Json.starsAwarded, 2);
  assert.equal(day2Json.totalStars, 4);

  // 5) Reload persistence via buildStudentRecordFromFirestore
  const hydrated = buildStudentRecordFromFirestore({
    uid,
    studentId,
    studentData: docs.get(`students/${studentId}`)!,
    submissionsDocs: listSubmissionDocsForStudent(docs, studentId),
  });
  assert.equal(hydrated.stars, 4);
  assert.equal(hydrated.days[1].english.status, 'auto_approved');
  assert.equal(hydrated.days[2].english.status, 'auto_approved');
  assert.equal(hydrated.days[3].english.status, 'not_started');

  // 6) Teacher dashboard summary & review history see auto_approved without duplication
  const summary = computeClassroomReportSummary('honey', [hydrated], 1);
  assert.equal(summary.totalStars, 4);
  assert.equal(summary.autoApprovedCount, 2);
  assert.equal(summary.subjectApprovedCounts.english, 1);

  const history = extractSubmissionReviewHistory({
    students: [hydrated],
    allowedClassrooms: new Set(['honey']),
    allowedSubjects: new Set(['english']),
  });
  assert.equal(history.length, 2);
  assert.ok(history.every((item) => item.status === 'auto_approved'));
});

test('Ocean KG2: Day 1 & Day 2 auto-grade, retry idempotency, wrong answer, reload persistence, and teacher view', async () => {
  const uid = 'uid_ocean_1';
  const studentId = '2001';
  const { db, docs } = createFakeAdminDb({
    'academySettings/academy': { openedDays: [1, 2] },
    [`users/${uid}`]: {
      role: 'student',
      active: true,
      studentId,
      classroomId: 'ocean',
    },
    [`students/${studentId}`]: {
      id: studentId,
      authUid: uid,
      name: 'نور المحيط',
      classroomId: 'ocean',
      stars: 0,
      badges: [],
      currentDay: 1,
    },
  });

  const handler = createTasksSubmitHandler({
    verifyBearerToken: (async () =>
      makeStudentSession('ocean', studentId, uid)) as never,
    getAdminDb: () => db as never,
  });

  // 1) Wrong answer must NOT approve or write status
  const wrongRes = await handler(
    buildRequest({
      day: 1,
      subjectId: 'english',
      answer: buildWrongAnswer('ocean', 1),
    })
  );
  assert.equal(wrongRes.status, 200);
  const wrongJson = (await wrongRes.json()) as Record<string, unknown>;
  assert.equal(wrongJson.approved, false);
  assert.equal(wrongJson.starsAwarded, 0);
  assert.equal(docs.has(`submissions/${studentId}_1_english`), false);

  // 2) Correct Ocean Day 1 answer approves and grants +2 stars
  const okRes = await handler(
    buildRequest({
      day: 1,
      subjectId: 'english',
      answer: buildValidAnswer('ocean', 1),
    })
  );
  assert.equal(okRes.status, 200);
  const okJson = (await okRes.json()) as Record<string, unknown>;
  assert.equal(okJson.approved, true);
  assert.equal(okJson.status, 'auto_approved');
  assert.equal(okJson.starsAwarded, 2);
  assert.equal(okJson.totalStars, 2);
  assert.equal(okJson.alreadyCompleted, false);

  // 3) Retry Ocean Day 1 must NOT duplicate stars
  const retryRes = await handler(
    buildRequest({
      day: 1,
      subjectId: 'english',
      answer: buildValidAnswer('ocean', 1),
    })
  );
  assert.equal(retryRes.status, 200);
  const retryJson = (await retryRes.json()) as Record<string, unknown>;
  assert.equal(retryJson.approved, true);
  assert.equal(retryJson.status, 'auto_approved');
  assert.equal(retryJson.starsAwarded, 0);
  assert.equal(retryJson.totalStars, 2);
  assert.equal(retryJson.alreadyCompleted, true);

  // 4) Ocean Day 2 with student.currentDay still 1 (dayOverride path)
  const day2Res = await handler(
    buildRequest({
      day: 2,
      subjectId: 'english',
      answer: buildValidAnswer('ocean', 2),
    })
  );
  assert.equal(day2Res.status, 200);
  const day2Json = (await day2Res.json()) as Record<string, unknown>;
  assert.equal(day2Json.approved, true);
  assert.equal(day2Json.status, 'auto_approved');
  assert.equal(day2Json.starsAwarded, 2);
  assert.equal(day2Json.totalStars, 4);

  // 5) Reload persistence
  const parsedDay1 = mapSubmissionDocToTaskProgress(
    docs.get(`submissions/${studentId}_1_english`)!
  );
  assert.ok(parsedDay1);
  assert.equal(parsedDay1.progress.status, 'auto_approved');

  const hydrated = buildStudentRecordFromFirestore({
    uid,
    studentId,
    studentData: docs.get(`students/${studentId}`)!,
    submissionsDocs: listSubmissionDocsForStudent(docs, studentId),
  });
  assert.equal(hydrated.stars, 4);
  assert.equal(hydrated.days[1].english.status, 'auto_approved');
  assert.equal(hydrated.days[2].english.status, 'auto_approved');
  assert.equal(hydrated.days[3].english.status, 'not_started');

  // 6) Teacher dashboard summary & review history
  const summary = computeClassroomReportSummary('ocean', [hydrated], 2);
  assert.equal(summary.totalStars, 4);
  assert.equal(summary.autoApprovedCount, 2);
  assert.equal(summary.subjectApprovedCounts.english, 1);

  const history = extractSubmissionReviewHistory({
    students: [hydrated],
    allowedClassrooms: new Set(['ocean']),
    allowedSubjects: new Set(['english']),
  });
  assert.equal(history.length, 2);
  assert.ok(history.every((item) => item.status === 'auto_approved'));
});

test('UI render check: Honey & Ocean views render properly with open academySettings and Ocean Day 1 approved words', () => {
  const honeyHtml = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: makeEmptyStudentRecord('honey', '1001', 1),
      academySettings: {
        openedDays: [1, 2],
        updatedAt: '2026-12-20T00:00:00.000Z',
        updatedByName: 'الإدارة',
      },
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => {},
      onSubmitAutoTask: async () => ({
        approved: false,
        score: 0,
        starsAwarded: 0,
        totalStars: 0,
        feedback: 'اختبار',
      }),
      onClose: () => {},
    })
  );
  assert.match(honeyHtml, /data-testid="honey-english-lesson-view"/);
  assert.match(honeyHtml, /Apple/);

  const oceanHtml = renderToStaticMarkup(
    React.createElement(OceanEnglishLessonView, {
      student: makeEmptyStudentRecord('ocean', '2001', 1),
      academySettings: {
        openedDays: [1, 2],
        updatedAt: '2026-12-20T00:00:00.000Z',
        updatedByName: 'الإدارة',
      },
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => {},
      onSubmitAutoTask: async () => ({
        approved: false,
        score: 0,
        starsAwarded: 0,
        totalStars: 0,
        feedback: 'اختبار',
      }),
      onClose: () => {},
    })
  );
  assert.match(oceanHtml, /data-testid="ocean-english-lesson-view"/);
  for (const word of ['Apple', 'Ant', 'Back', 'Bag']) {
    assert.match(oceanHtml, new RegExp(word), `Expected Ocean Day 1 word ${word}`);
  }
});
