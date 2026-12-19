import assert from 'node:assert/strict';
import test from 'node:test';
import {
  validateSavedQuranRecordingMeta,
  verifyAutoGradedAnswer,
  verifyManualTaskSubmission,
} from '../netlify/functions/_shared/curriculumKey.ts';
import { createTasksSubmitManualHandler } from '../netlify/functions/tasks-submit-manual.ts';
import { getQuranSubmissionReadiness } from '../src/components/BuildingActivityModal.tsx';
import type { PendingLocalRecording } from '../src/services/recordingService.ts';

type StoredDoc = Record<string, unknown>;

function createFakeAdminDb(initialCollections: {
  users?: Record<string, StoredDoc>;
  students?: Record<string, StoredDoc>;
  submissions?: Record<string, StoredDoc>;
  academySettings?: Record<string, StoredDoc>;
}) {
  const defaultAcademySettings: Record<string, StoredDoc> = {
    academy: {
      openedDays: [1, 6],
      updatedAt: '2026-12-15T00:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
  };
  const store = new Map<string, Map<string, StoredDoc>>([
    ['users', new Map(Object.entries(structuredClone(initialCollections.users ?? {})))],
    [
      'students',
      new Map(Object.entries(structuredClone(initialCollections.students ?? {}))),
    ],
    [
      'submissions',
      new Map(
        Object.entries(structuredClone(initialCollections.submissions ?? {}))
      ),
    ],
    [
      'academySettings',
      new Map(
        Object.entries(
          structuredClone(initialCollections.academySettings ?? defaultAcademySettings)
        )
      ),
    ],
  ]);

  let writeCount = 0;

  const makeDocRef = (colName: string, docId: string) => ({
    __colName: colName,
    __docId: docId,
    async get() {
      const col = store.get(colName);
      const data = col?.get(docId);
      return {
        exists: data !== undefined,
        id: docId,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
  });

  const db = {
    collection(colName: string) {
      return {
        doc(docId: string) {
          return makeDocRef(colName, docId);
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (ref: { __colName: string; __docId: string }) => Promise<{
          exists: boolean;
          id: string;
          data: () => StoredDoc | undefined;
        }>;
        set: (
          ref: { __colName: string; __docId: string },
          data: StoredDoc,
          opts?: { merge?: boolean }
        ) => void;
        update: (
          ref: { __colName: string; __docId: string },
          data: StoredDoc
        ) => void;
      }) => Promise<T>
    ): Promise<T> {
      const stagedWrites: Array<() => void> = [];
      const tx = {
        async get(ref: { __colName: string; __docId: string }) {
          return makeDocRef(ref.__colName, ref.__docId).get();
        },
        set(
          ref: { __colName: string; __docId: string },
          data: StoredDoc,
          opts?: { merge?: boolean }
        ) {
          stagedWrites.push(() => {
            writeCount++;
            if (!store.has(ref.__colName)) {
              store.set(ref.__colName, new Map());
            }
            const col = store.get(ref.__colName)!;
            const prev = col.get(ref.__docId);
            const next =
              opts?.merge && prev
                ? { ...prev, ...structuredClone(data) }
                : structuredClone(data);
            col.set(ref.__docId, next);
          });
        },
        update(ref: { __colName: string; __docId: string }, data: StoredDoc) {
          stagedWrites.push(() => {
            writeCount++;
            const col = store.get(ref.__colName)!;
            const prev = col.get(ref.__docId);
            if (!prev) {
              throw new Error(`Missing doc for update: ${ref.__colName}/${ref.__docId}`);
            }
            col.set(ref.__docId, { ...prev, ...structuredClone(data) });
          });
        },
      };

      const result = await fn(tx);
      for (const apply of stagedWrites) {
        apply();
      }
      return result;
    },
  };

  return {
    db: db as unknown as ReturnType<
      typeof import('../netlify/functions/_shared/authGuard.ts').getAdminDb
    >,
    getDoc(colName: string, docId: string) {
      return store.get(colName)?.get(docId);
    },
    getWriteCount() {
      return writeCount;
    },
  };
}

function makeValidRecordingMeta(overrides: Record<string, unknown> = {}) {
  return {
    bucket: 'student-recordings',
    storagePath:
      'classrooms/honey/students/990001/days/day_1/subjects/quran/rec_1700000000000_abcdef123456.m4a',
    mimeType: 'audio/mp4',
    sizeBytes: 48_120,
    durationSec: 18.5,
    sha256: 'a'.repeat(64),
    uploadedAt: '2026-12-13T10:00:00.000Z',
    uploadedByUid: 'stu_990001',
    uploadedByRole: 'student',
    ...overrides,
  };
}

function makeStudentDecodedToken(
  overrides: Partial<{
    uid: string;
    studentId: string;
    classroomId: string;
  }> = {}
) {
  return {
    uid: overrides.uid ?? 'stu_990001',
    role: 'student',
    studentId: overrides.studentId ?? '990001',
    classroomId: overrides.classroomId ?? 'honey',
  };
}

function makePostRequest(body: unknown) {
  return new Request('https://example.test/api/tasks-submit-manual', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-token',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
}

test('1. Refuses Quran submission when no recording exists in Firestore and awards 0 stars', async () => {
  const fakeDb = createFakeAdminDb({
    users: {
      stu_990001: {
        role: 'student',
        active: true,
        studentId: '990001',
        classroomId: 'honey',
      },
    },
    students: {
      '990001': {
        id: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        stars: 3,
      },
    },
    submissions: {},
  });

  const handler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentDecodedToken() as never,
    getAdminDb: () => fakeDb.db,
  });

  const res = await handler(
    makePostRequest({
      day: 1,
      subjectId: 'quran',
      submission: {
        confirmedComplete: true,
        surahId: '2',
        ayahNumber: 285,
        ayahRange: 'الآية ٢٨٥',
        recitationMode: 'recorded',
      },
    })
  );

  assert.equal(res.status, 400);
  const payload = (await res.json()) as Record<string, unknown>;
  assert.equal(payload.submitted, false);
  assert.equal(payload.starsAwarded, 0);
  assert.equal(fakeDb.getWriteCount(), 0);
  assert.equal(fakeDb.getDoc('students', '990001')?.stars, 3);
  assert.equal(fakeDb.getDoc('submissions', '990001_1_quran'), undefined);
});

test('2. Refuses Quran submission when submission doc exists without valid recordingMeta (e.g., upload failed before saving metadata)', async () => {
  const fakeDb = createFakeAdminDb({
    users: {
      stu_990001: {
        role: 'student',
        active: true,
        studentId: '990001',
        classroomId: 'honey',
      },
    },
    students: {
      '990001': {
        id: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        stars: 3,
      },
    },
    submissions: {
      '990001_1_quran': {
        studentId: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        day: 1,
        subjectId: 'quran',
        status: 'not_started',
        awardedTier: 0,
      },
    },
  });

  const handler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentDecodedToken() as never,
    getAdminDb: () => fakeDb.db,
  });

  const res = await handler(
    makePostRequest({
      day: 1,
      subjectId: 'quran',
      submission: {
        confirmedComplete: true,
        surahId: '2',
        ayahNumber: 285,
        ayahRange: 'الآية ٢٨٥',
        recitationMode: 'recorded',
      },
    })
  );

  assert.equal(res.status, 400);
  const payload = (await res.json()) as Record<string, unknown>;
  assert.equal(payload.submitted, false);
  assert.equal(payload.starsAwarded, 0);
  assert.equal(fakeDb.getWriteCount(), 0);
  assert.equal(fakeDb.getDoc('students', '990001')?.stars, 3);
});

test('3. Refuses oral_direct bypass even when a valid recordingMeta exists in Firestore', async () => {
  const unitCheck = verifyManualTaskSubmission(1, 'quran', {
    confirmedComplete: true,
    surahId: '2',
    ayahNumber: 285,
    ayahRange: 'الآية ٢٨٥',
    recitationMode: 'oral_direct',
  });
  assert.equal(unitCheck.valid, false);

  const fakeDb = createFakeAdminDb({
    users: {
      stu_990001: {
        role: 'student',
        active: true,
        studentId: '990001',
        classroomId: 'honey',
      },
    },
    students: {
      '990001': {
        id: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        stars: 4,
      },
    },
    submissions: {
      '990001_1_quran': {
        studentId: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        day: 1,
        subjectId: 'quran',
        status: 'not_started',
        awardedTier: 0,
        recordingMeta: makeValidRecordingMeta(),
      },
    },
  });

  const handler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentDecodedToken() as never,
    getAdminDb: () => fakeDb.db,
  });

  const res = await handler(
    makePostRequest({
      day: 1,
      subjectId: 'quran',
      submission: {
        confirmedComplete: true,
        surahId: '2',
        ayahNumber: 285,
        ayahRange: 'الآية ٢٨٥',
        recitationMode: 'oral_direct',
      },
    })
  );

  assert.equal(res.status, 400);
  const payload = (await res.json()) as Record<string, unknown>;
  assert.equal(payload.submitted, false);
  assert.equal(payload.starsAwarded, 0);
  assert.equal(fakeDb.getWriteCount(), 0);
});

test('4. Refuses client-forged recording fields in request body or submission payload', async () => {
  const subCheck = verifyManualTaskSubmission(1, 'quran', {
    confirmedComplete: true,
    surahId: '2',
    ayahNumber: 285,
    recitationMode: 'recorded',
    recordingMeta: makeValidRecordingMeta(),
  });
  assert.equal(subCheck.valid, false);

  const fakeDb = createFakeAdminDb({
    users: {
      stu_990001: {
        role: 'student',
        active: true,
        studentId: '990001',
        classroomId: 'honey',
      },
    },
    students: {
      '990001': {
        id: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        stars: 0,
      },
    },
  });

  const handler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentDecodedToken() as never,
    getAdminDb: () => fakeDb.db,
  });

  const res = await handler(
    makePostRequest({
      day: 1,
      subjectId: 'quran',
      recordingMeta: makeValidRecordingMeta(),
      submission: {
        confirmedComplete: true,
        surahId: '2',
        ayahNumber: 285,
        recitationMode: 'recorded',
      },
    })
  );

  assert.equal(res.status, 400);
  assert.equal(fakeDb.getWriteCount(), 0);
});

test('5. Refuses recordingMeta belonging to another student, another day, or another subject', async () => {
  const wrongStudentPath = validateSavedQuranRecordingMeta({
    submissionDocExists: true,
    submissionData: {
      studentId: '990001',
      authUid: 'stu_990001',
      classroomId: 'honey',
      day: 1,
      subjectId: 'quran',
      recordingMeta: makeValidRecordingMeta({
        storagePath:
          'classrooms/honey/students/990002/days/day_1/subjects/quran/rec_1.m4a',
      }),
    },
    expectedStudentId: '990001',
    expectedAuthUid: 'stu_990001',
    expectedClassroomId: 'honey',
    expectedDay: 1,
  });
  assert.equal(wrongStudentPath.valid, false);

  const wrongDayPath = validateSavedQuranRecordingMeta({
    submissionDocExists: true,
    submissionData: {
      studentId: '990001',
      authUid: 'stu_990001',
      classroomId: 'honey',
      day: 2,
      subjectId: 'quran',
      recordingMeta: makeValidRecordingMeta({
        storagePath:
          'classrooms/honey/students/990001/days/day_2/subjects/quran/rec_2.m4a',
      }),
    },
    expectedStudentId: '990001',
    expectedAuthUid: 'stu_990001',
    expectedClassroomId: 'honey',
    expectedDay: 1,
  });
  assert.equal(wrongDayPath.valid, false);

  const wrongUploaderUid = validateSavedQuranRecordingMeta({
    submissionDocExists: true,
    submissionData: {
      studentId: '990001',
      authUid: 'stu_990001',
      classroomId: 'honey',
      day: 1,
      subjectId: 'quran',
      recordingMeta: makeValidRecordingMeta({
        uploadedByUid: 'stu_990002',
        uploadedByRole: 'student',
      }),
    },
    expectedStudentId: '990001',
    expectedAuthUid: 'stu_990001',
    expectedClassroomId: 'honey',
    expectedDay: 1,
  });
  assert.equal(wrongUploaderUid.valid, false);

  const wrongSubjectPath = validateSavedQuranRecordingMeta({
    submissionDocExists: true,
    submissionData: {
      studentId: '990001',
      authUid: 'stu_990001',
      classroomId: 'honey',
      day: 1,
      subjectId: 'quran',
      recordingMeta: makeValidRecordingMeta({
        storagePath:
          'classrooms/honey/students/990001/days/day_1/subjects/noor/rec_1.m4a',
      }),
    },
    expectedStudentId: '990001',
    expectedAuthUid: 'stu_990001',
    expectedClassroomId: 'honey',
    expectedDay: 1,
  });
  assert.equal(wrongSubjectPath.valid, false);

  // Full handler refusal when storagePath in Firestore points to day 2 while submitting day 1
  const fakeDb = createFakeAdminDb({
    users: {
      stu_990001: {
        role: 'student',
        active: true,
        studentId: '990001',
        classroomId: 'honey',
      },
    },
    students: {
      '990001': {
        id: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        stars: 2,
      },
    },
    submissions: {
      '990001_1_quran': {
        studentId: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        day: 1,
        subjectId: 'quran',
        status: 'not_started',
        awardedTier: 0,
        recordingMeta: makeValidRecordingMeta({
          storagePath:
            'classrooms/honey/students/990001/days/day_2/subjects/quran/rec_1.m4a',
        }),
      },
    },
  });

  const handler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentDecodedToken() as never,
    getAdminDb: () => fakeDb.db,
  });

  const res = await handler(
    makePostRequest({
      day: 1,
      subjectId: 'quran',
      submission: {
        confirmedComplete: true,
        surahId: '2',
        ayahNumber: 285,
        recitationMode: 'recorded',
      },
    })
  );

  assert.equal(res.status, 400);
  assert.equal(fakeDb.getWriteCount(), 0);
});

test('6. Accepts valid pre-saved Quran recording, awards +1 star once on first submission, and prevents duplicate stars on resubmission', async () => {
  const fakeDb = createFakeAdminDb({
    users: {
      stu_990001: {
        role: 'student',
        active: true,
        studentId: '990001',
        classroomId: 'honey',
      },
    },
    students: {
      '990001': {
        id: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        stars: 5,
      },
    },
    submissions: {
      '990001_6_quran': {
        studentId: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        day: 6,
        subjectId: 'quran',
        status: 'not_started',
        awardedTier: 0,
        recordingMeta: makeValidRecordingMeta({
          storagePath:
            'classrooms/honey/students/990001/days/day_6/subjects/quran/rec_1700000000000_abcdef123456.webm',
          mimeType: 'audio/webm',
        }),
      },
    },
  });

  const handler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentDecodedToken() as never,
    getAdminDb: () => fakeDb.db,
  });

  // First submission (Day 6 -> Ayah 286)
  const firstRes = await handler(
    makePostRequest({
      day: 6,
      subjectId: 'quran',
      submission: {
        confirmedComplete: true,
        surahId: '2',
        ayahNumber: 286,
        ayahRange: 'الآية ٢٨٦',
        recitationMode: 'recorded',
      },
    })
  );

  assert.equal(firstRes.status, 200);
  const firstPayload = (await firstRes.json()) as Record<string, unknown>;
  assert.equal(firstPayload.submitted, true);
  assert.equal(firstPayload.status, 'pending_review');
  assert.equal(firstPayload.masteryVerified, false);
  assert.equal(firstPayload.awardedTier, 1);
  assert.equal(firstPayload.starsAwarded, 1);
  assert.equal(firstPayload.totalStars, 6);
  assert.equal(firstPayload.alreadySubmitted, false);

  const savedSub = fakeDb.getDoc('submissions', '990001_6_quran');
  assert.equal(savedSub?.status, 'pending_review');
  assert.ok(savedSub?.recordingMeta, 'recordingMeta must be preserved after merge');

  // Second submission (duplicate / after return_for_review) grants 0 extra stars
  const secondRes = await handler(
    makePostRequest({
      day: 6,
      subjectId: 'quran',
      submission: {
        confirmedComplete: true,
        surahId: '2',
        ayahNumber: 286,
        ayahRange: 'الآية ٢٨٦',
        recitationMode: 'recorded',
      },
    })
  );

  assert.equal(secondRes.status, 200);
  const secondPayload = (await secondRes.json()) as Record<string, unknown>;
  assert.equal(secondPayload.submitted, true);
  assert.equal(secondPayload.status, 'pending_review');
  assert.equal(secondPayload.awardedTier, 1);
  assert.equal(secondPayload.starsAwarded, 0);
  assert.equal(secondPayload.totalStars, 6);
  assert.equal(secondPayload.alreadySubmitted, true);
  assert.equal(fakeDb.getDoc('students', '990001')?.stars, 6);
});

test('7. UI readiness guard enforces recording upload + Firestore confirmation and rejects local-memory-only recordings', () => {
  const localPending: PendingLocalRecording = {
    key: '990001_1_quran',
    studentId: '990001',
    day: 1,
    subjectId: 'quran',
    blob: new Blob(['abc'], { type: 'audio/mp4' }),
    previewUrl: 'blob:test',
    mimeType: 'audio/mp4',
    sizeBytes: 3,
    durationSec: 4,
    uploadStatus: 'ready',
  };

  // No recording at all -> disabled
  const none = getQuranSubmissionReadiness({
    taskStatus: 'not_started',
    cloudRecording: undefined,
    pendingRecording: null,
    isSubmitting: false,
  });
  assert.equal(none.canSubmit, false);
  assert.ok(none.blockingReason);

  // In-memory only ('ready') -> NOT allowed to submit
  const memoryOnly = getQuranSubmissionReadiness({
    taskStatus: 'not_started',
    cloudRecording: undefined,
    pendingRecording: localPending,
    isSubmitting: false,
  });
  assert.equal(memoryOnly.canSubmit, false);

  // Uploading -> disabled
  const uploading = getQuranSubmissionReadiness({
    taskStatus: 'not_started',
    cloudRecording: undefined,
    pendingRecording: { ...localPending, uploadStatus: 'uploading' },
    isSubmitting: false,
  });
  assert.equal(uploading.canSubmit, false);

  // Failed upload (even if an older cloud recording existed) -> disabled until retried or discarded
  const failed = getQuranSubmissionReadiness({
    taskStatus: 'not_started',
    cloudRecording: {
      bucket: 'student-recordings',
      mimeType: 'audio/mp4',
      sizeBytes: 1200,
      durationSec: 12,
      sha256: 'b'.repeat(64),
      uploadedAt: '2026-12-13T10:00:00.000Z',
      hasRecording: true,
    },
    pendingRecording: { ...localPending, uploadStatus: 'failed' },
    isSubmitting: false,
  });
  assert.equal(failed.canSubmit, false);

  // Confirmed in Firestore and no pending local recording -> enabled
  const ready = getQuranSubmissionReadiness({
    taskStatus: 'not_started',
    cloudRecording: {
      bucket: 'student-recordings',
      mimeType: 'audio/mp4',
      sizeBytes: 1200,
      durationSec: 12,
      sha256: 'b'.repeat(64),
      uploadedAt: '2026-12-13T10:00:00.000Z',
      hasRecording: true,
    },
    pendingRecording: null,
    isSubmitting: false,
  });
  assert.equal(ready.canSubmit, true);
  assert.equal(ready.blockingReason, null);
});

test('8. Other subjects (Noor, English, Math) remain completely unaffected', async () => {
  // Noor still submits cleanly without requiring a recordingMeta doc
  const fakeDb = createFakeAdminDb({
    users: {
      stu_990001: {
        role: 'student',
        active: true,
        studentId: '990001',
        classroomId: 'honey',
      },
    },
    students: {
      '990001': {
        id: '990001',
        authUid: 'stu_990001',
        classroomId: 'honey',
        stars: 1,
      },
    },
    submissions: {},
  });

  const handler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => makeStudentDecodedToken() as never,
    getAdminDb: () => fakeDb.db,
  });

  const noorRes = await handler(
    makePostRequest({
      day: 1,
      subjectId: 'noor',
      submission: {
        confirmedComplete: true,
        tappedSyllables: [0, 1, 2],
      },
    })
  );
  assert.equal(noorRes.status, 200);
  const noorPayload = (await noorRes.json()) as Record<string, unknown>;
  assert.equal(noorPayload.submitted, true);
  assert.equal(noorPayload.starsAwarded, 1);
  assert.equal(noorPayload.totalStars, 2);

  // Math & English auto-grading unaffected
  const mathRes = verifyAutoGradedAnswer(7, 'math', { number: 2 });
  assert.equal(mathRes.valid, true);
  if (mathRes.valid) {
    assert.equal(mathRes.correct, true);
  }

  const englishRes = verifyAutoGradedAnswer(1, 'english', { letter: 'A' });
  assert.equal(englishRes.valid, true);
  if (englishRes.valid) {
    assert.equal(englishRes.correct, true);
  }

  // Closed day (Day 3 not in openedDays [1, 6]) is rejected with 403 and zero writes
  const writesBeforeClosed = fakeDb.getWriteCount();
  const closedDayRes = await handler(
    makePostRequest({
      day: 3,
      subjectId: 'noor',
      submission: {
        confirmedComplete: true,
        tappedSyllables: [0, 1, 2],
      },
    })
  );
  assert.equal(closedDayRes.status, 403);
  assert.equal(fakeDb.getWriteCount(), writesBeforeClosed);
});
