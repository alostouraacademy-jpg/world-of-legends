import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { createRecordingsUploadHandler } from '../netlify/functions/recordings-upload.ts';
import { createTasksSubmitManualHandler } from '../netlify/functions/tasks-submit-manual.ts';
import { createTasksReviewHandler } from '../netlify/functions/tasks-review.ts';
import { validateSavedRecordingMeta } from '../netlify/functions/_shared/curriculumKey.ts';
import { MAX_RECORDING_SIZE_BYTES } from '../netlify/functions/_shared/supabaseStorage.ts';
import { CLIENT_MAX_RECORDING_SIZE_BYTES } from '../src/services/apiClient.ts';
import {
  CLIENT_MAX_RECORDING_DURATION_SECONDS,
  CLIENT_MIN_RECORDING_DURATION_SECONDS,
  validateLocalRecordingBeforeUpload,
} from '../src/services/recordingService.ts';
import { DailyTasksModal } from '../src/components/DailyTasksModal.tsx';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import type { BuildingId, ClassroomId, StudentRecord } from '../src/types/academy.ts';

function createMockDb(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store = new Map<string, Record<string, unknown>>();
  for (const [k, v] of Object.entries(initialDocs)) {
    store.set(k, structuredClone(v));
  }
  let autoId = 0;

  const makeDocRef = (docPath: string) => ({
    path: docPath,
    id: docPath.split('/').pop() || `doc_${++autoId}`,
    async get() {
      const data = store.get(docPath);
      return {
        exists: data !== undefined,
        id: docPath.split('/').pop() || '',
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
    async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
      if (options?.merge && store.has(docPath)) {
        store.set(docPath, {
          ...store.get(docPath)!,
          ...structuredClone(data),
        });
      } else {
        store.set(docPath, structuredClone(data));
      }
    },
    async update(data: Record<string, unknown>) {
      const existing = store.get(docPath) ?? {};
      store.set(docPath, { ...existing, ...structuredClone(data) });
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
      const stagedSets: Array<{
        path: string;
        data: Record<string, unknown>;
        merge?: boolean;
      }> = [];
      const stagedUpdates: Array<{
        path: string;
        data: Record<string, unknown>;
      }> = [];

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
          stagedSets.push({
            path: ref.path,
            data: structuredClone(data),
            merge: options?.merge,
          });
        },
        update(ref: { path: string }, data: Record<string, unknown>) {
          stagedUpdates.push({
            path: ref.path,
            data: structuredClone(data),
          });
        },
      };

      const res = await fn(tx);
      for (const s of stagedSets) {
        if (s.merge && store.has(s.path)) {
          store.set(s.path, { ...store.get(s.path)!, ...s.data });
        } else {
          store.set(s.path, s.data);
        }
      }
      for (const u of stagedUpdates) {
        const cur = store.get(u.path) ?? {};
        store.set(u.path, { ...cur, ...u.data });
      }
      return res;
    },
  };

  return { db: db as unknown as Firestore, store };
}

function makeWebmBlob(byteLength = 64, seed = 0x11): Blob {
  const bytes = new Uint8Array(Math.max(4, byteLength));
  bytes[0] = 0x1a;
  bytes[1] = 0x45;
  bytes[2] = 0xdf;
  bytes[3] = 0xa3;
  if (bytes.length > 4) bytes[4] = seed;
  return new Blob([bytes], { type: 'audio/webm' });
}

function makeFormData(params: {
  day: number;
  subjectId: string;
  durationSec: number;
  sizeBytes?: number;
}): FormData {
  const fd = new FormData();
  fd.append('day', String(params.day));
  fd.append('subjectId', params.subjectId);
  fd.append('durationSec', String(params.durationSec));
  fd.append('file', makeWebmBlob(params.sizeBytes ?? 64), `day_${params.day}.webm`);
  return fd;
}

function tokenStudent(studentId: string, classroomId: ClassroomId): DecodedIdToken {
  return {
    uid: `stu_uid_${studentId}`,
    role: 'student',
    studentId,
    classroomId,
  } as unknown as DecodedIdToken;
}

function tokenTeacher(
  uid: string,
  staffId: string,
  classrooms: ClassroomId[],
  subjects: string[]
): DecodedIdToken {
  return {
    uid,
    role: 'teacher',
    staffId,
    classrooms,
    subjects,
    claimsVersion: 1,
  } as unknown as DecodedIdToken;
}

function makeBaseDocs(openedDays: number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
  return {
    'academySettings/academy': { openedDays },
    'users/stu_uid_1001': {
      role: 'student',
      active: true,
      studentId: '1001',
      classroomId: 'honey',
    },
    'students/1001': {
      id: '1001',
      authUid: 'stu_uid_1001',
      name: 'طالبة العسل',
      classroomId: 'honey',
      stars: 10,
      badges: [],
      currentDay: 1,
    },
    'users/uid_yasmin': {
      role: 'teacher',
      active: true,
      staffId: 'teacher_yasmin',
      name: 'أ. ياسمين بادبيان',
      claimsVersion: 1,
      classrooms: ['train', 'honey'],
      subjects: ['noor', 'spelling'],
    },
  } as Record<string, Record<string, unknown>>;
}

function makeStudent(classroomId: ClassroomId, currentDay = 1): StudentRecord {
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
    id: '1001',
    name: 'طالب اختبار',
    classroomId,
    stars: 0,
    badges: [],
    currentDay,
    avatar: {
      gender: 'girl',
      outfitColor: '#F59E0B',
      hairColor: '#3B2820',
      headwearColor: '#FDE68A',
      backpackColor: '#B45309',
    },
    days,
  };
}

function collectElements(node: React.ReactNode, out: React.ReactElement[] = []): React.ReactElement[] {
  if (Array.isArray(node)) {
    for (const child of node) collectElements(child, out);
  } else if (React.isValidElement(node)) {
    out.push(node);
    const props = node.props as { children?: React.ReactNode };
    if (props?.children) collectElements(props.children, out);
  }
  return out;
}

test('Audit Fix 1: Server rejects audio upload and recorded submit on watch-only Days 1-4 & 6-9, preserves closed 403, allows Days 5 & 10', async () => {
  let supabaseUploadCalls = 0;
  const { db, store } = createMockDb(makeBaseDocs([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));

  const uploadHandler = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenStudent('1001', 'honey'),
    getAdminDb: () => db,
    uploadRecordingObject: async (args) => {
      supabaseUploadCalls++;
      return {
        bucket: 'student-recordings',
        objectPath: args.objectPath,
        fullKey: `student-recordings/${args.objectPath}`,
        sizeBytes: args.data.byteLength,
        contentType: args.contentType,
      };
    },
  });
  const submitHandler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenStudent('1001', 'honey'),
    getAdminDb: () => db,
  });

  // Watch-only Days 1-4 & 6-9 reject audio upload (400) and recorded submit (400) with zero uploads
  for (const day of [1, 2, 3, 4, 6, 7, 8, 9]) {
    const upRes = await uploadHandler(
      new Request('https://example.test/api/recordings-upload', {
        method: 'POST',
        body: makeFormData({ day, subjectId: 'spelling', durationSec: 10 }),
      })
    );
    assert.equal(upRes.status, 400, `Day ${day} upload must return 400`);
    assert.equal(supabaseUploadCalls, 0);
    assert.equal(store.get(`submissions/1001_${day}_spelling`), undefined);

    const recSubRes = await submitHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day,
          subjectId: 'spelling',
          submission: { confirmedComplete: true },
        }),
      })
    );
    assert.equal(recSubRes.status, 400, `Day ${day} non-watch_only submit must return 400`);

    const badModeRes = await submitHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day,
          subjectId: 'spelling',
          submission: { confirmedComplete: true, mode: 'oral_direct' },
        }),
      })
    );
    assert.equal(badModeRes.status, 400, `Day ${day} invalid mode must return 400`);
  }

  // Recording Days 5 & 10 still upload + submit cleanly with 0 stars
  for (const day of [5, 10]) {
    const upRes = await uploadHandler(
      new Request('https://example.test/api/recordings-upload', {
        method: 'POST',
        body: makeFormData({ day, subjectId: 'spelling', durationSec: 25 }),
      })
    );
    assert.equal(upRes.status, 200, `Day ${day} upload must succeed`);
    const subRes = await submitHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day,
          subjectId: 'spelling',
          submission: { confirmedComplete: true },
        }),
      })
    );
    assert.equal(subRes.status, 200, `Day ${day} recorded submit must succeed`);
    const subBody = (await subRes.json()) as { status: string; starsAwarded: number };
    assert.equal(subBody.status, 'pending_review');
    assert.equal(subBody.starsAwarded, 0);
  }
  assert.equal(store.get('students/1001')?.stars, 10);

  // Closed day still returns 403 first
  const { db: closedDb } = createMockDb(makeBaseDocs([1]));
  const closedUpload = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenStudent('1001', 'honey'),
    getAdminDb: () => closedDb,
  });
  const closedRes = await closedUpload(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeFormData({ day: 2, subjectId: 'spelling', durationSec: 10 }),
    })
  );
  assert.equal(closedRes.status, 403);
});

test('Audit Fix 2: watch_only CANNOT overwrite any prior recording/review state (409), preserving recordingMeta, attempts & stars', async () => {
  const existingRecMeta = {
    bucket: 'student-recordings',
    storagePath: 'classrooms/honey/students/1001/days/day_1/subjects/spelling/attempt_1.webm',
    mimeType: 'audio/webm',
    sizeBytes: 1200,
    durationSec: 15,
    sha256: 'b'.repeat(64),
    uploadedAt: '2026-12-18T10:00:00.000Z',
    uploadedByUid: 'stu_uid_1001',
    uploadedByRole: 'student',
    hasRecording: true,
  };
  const existingAttempts = [{ attemptNumber: 1, storagePath: existingRecMeta.storagePath }];

  const protectedStates: Array<Record<string, unknown>> = [
    { status: 'pending_review', spellingLocked: true, recordingMeta: existingRecMeta, attempts: existingAttempts },
    { status: 'needs_practice', spellingLocked: true, recordingMeta: existingRecMeta, attempts: existingAttempts },
    { status: 're_record_requested', spellingLocked: false, recordingMeta: existingRecMeta, attempts: existingAttempts },
    { status: 'teacher_approved', spellingLocked: true, recordingMeta: existingRecMeta, attempts: existingAttempts },
    { status: 'not_started', spellingLocked: true },
    { status: 'not_started', spellingLocked: false, recordingMeta: existingRecMeta },
    { status: 'not_started', spellingLocked: false, attempts: existingAttempts },
  ];

  for (const state of protectedStates) {
    const docs = makeBaseDocs([1]);
    docs['submissions/1001_1_spelling'] = {
      studentId: '1001',
      authUid: 'stu_uid_1001',
      classroomId: 'honey',
      day: 1,
      subjectId: 'spelling',
      ...state,
    };
    const beforeSnapshot = structuredClone(docs['submissions/1001_1_spelling']);
    const { db, store } = createMockDb(docs);
    const submitHandler = createTasksSubmitManualHandler({
      verifyBearerToken: async () => tokenStudent('1001', 'honey'),
      getAdminDb: () => db,
    });

    const res = await submitHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day: 1,
          subjectId: 'spelling',
          submission: { confirmedComplete: true, mode: 'watch_only' },
        }),
      })
    );
    assert.equal(res.status, 409, `State ${JSON.stringify(state)} must reject watch_only overwrite with 409`);
    assert.deepEqual(store.get('submissions/1001_1_spelling'), beforeSnapshot);
    assert.equal(store.get('students/1001')?.stars, 10);
  }
});

test('Audit Fix 3: Spelling routing works across ALL 4 classrooms (honey, ocean, fun, train) while Noor stays on reading_house', () => {
  const homeSrc = fs.readFileSync('src/components/ClassroomHomeView.tsx', 'utf8');
  assert.equal(/onOpenSpelling=\{\s*student\.classroomId\s*===/.test(homeSrc), false);

  for (const classroomId of ['honey', 'ocean', 'fun', 'train'] as const) {
    const homeHtml = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(classroomId, 1),
        academySettings: {
          openedDays: [1, 5, 10],
          updatedAt: '2026-12-20T00:00:00.000Z',
          updatedByName: 'الإدارة',
        },
        academySettingsLoaded: true,
        onUpdateAvatar: () => undefined,
        onSelectDay: () => undefined,
        onSubmitAutoTask: async () => ({
          approved: false,
          score: 0,
          starsAwarded: 0,
          totalStars: 0,
          feedback: '',
        }),
        onSubmitManualTask: async () => ({
          submitted: false,
          status: 'pending_review' as const,
          starsAwarded: 0,
          totalStars: 0,
          awardedTier: 0,
          masteryVerified: false,
          alreadySubmitted: false,
          rewardMeaning: '',
          feedback: '',
        }),
        onUploadRecording: async () => ({
          uploaded: false,
          deduplicated: false,
          replacedPrevious: false,
          starsAwarded: 0,
          submissionId: '',
          recording: {
            bucket: '',
            mimeType: '',
            sizeBytes: 0,
            durationSec: 0,
            sha256: '',
            uploadedAt: '',
            hasRecording: false,
          },
        }),
        onLogout: () => undefined,
      })
    );
    assert.ok(homeHtml.includes('data-subject-button="spelling"'));
    assert.ok(homeHtml.includes('data-subject-button="noor"'));

    const teleportCalls: BuildingId[] = [];
    let openedSpelling = 0;
    const modalTree = DailyTasksModal({
      student: makeStudent(classroomId, 1),
      academySettings: {
        openedDays: [1],
        updatedAt: '2026-12-20T00:00:00.000Z',
        updatedByName: 'الإدارة',
      },
      academySettingsLoaded: true,
      onSelectDay: () => undefined,
      onTeleportToBuilding: (b) => teleportCalls.push(b),
      onOpenSpelling: () => {
        openedSpelling++;
      },
      onClose: () => undefined,
    });
    const elements = collectElements(modalTree as React.ReactNode);
    const spBtn = elements.find(
      (el) => (el.props as Record<string, unknown>)['data-daily-subject-button'] === 'spelling'
    );
    const noorBtn = elements.find(
      (el) => (el.props as Record<string, unknown>)['data-daily-subject-button'] === 'noor'
    );
    assert.ok(spBtn);
    assert.ok(noorBtn);
    (spBtn.props as { onClick: () => void }).onClick();
    assert.equal(openedSpelling, 1);
    assert.deepEqual(teleportCalls, []);
    (noorBtn.props as { onClick: () => void }).onClick();
    assert.deepEqual(teleportCalls, ['reading_house']);
  }
});

test('Audit Fix 4: 4.5 MB synchronized limit supports full 180s audio while rejecting > 4.5 MB (413) safely within platform limits', async () => {
  assert.equal(CLIENT_MAX_RECORDING_SIZE_BYTES, 4_500_000);
  assert.equal(MAX_RECORDING_SIZE_BYTES, 4_500_000);

  // Realistic 180s audio (~3.6 MB) passes both client & server validators and upload handler
  const full180sBytes = 3_600_000;
  const full180sBlob = makeWebmBlob(full180sBytes);
  const clientOk = validateLocalRecordingBeforeUpload({
    blob: full180sBlob,
    durationSec: 180,
    mimeType: 'audio/webm',
  });
  assert.equal(clientOk.valid, true);

  const metaOk = validateSavedRecordingMeta({
    submissionDocExists: true,
    submissionData: {
      studentId: '1001',
      authUid: 'stu_uid_1001',
      classroomId: 'honey',
      day: 10,
      subjectId: 'spelling',
      recordingMeta: {
        bucket: 'student-recordings',
        storagePath: 'classrooms/honey/students/1001/days/day_10/subjects/spelling/attempt_1.webm',
        mimeType: 'audio/webm',
        sizeBytes: full180sBytes,
        durationSec: 180,
        sha256: 'c'.repeat(64),
        uploadedAt: '2026-12-20T07:00:00.000Z',
        uploadedByUid: 'stu_uid_1001',
        uploadedByRole: 'student',
      },
    },
    expectedStudentId: '1001',
    expectedAuthUid: 'stu_uid_1001',
    expectedClassroomId: 'honey',
    expectedDay: 10,
    expectedSubjectId: 'spelling',
  });
  assert.equal(metaOk.valid, true);

  const { db } = createMockDb(makeBaseDocs([5, 10]));
  const uploadHandler = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenStudent('1001', 'honey'),
    getAdminDb: () => db,
    uploadRecordingObject: async (args) => ({
      bucket: 'student-recordings',
      objectPath: args.objectPath,
      fullKey: `student-recordings/${args.objectPath}`,
      sizeBytes: args.data.byteLength,
      contentType: args.contentType,
    }),
  });

  const upOk = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeFormData({
        day: 10,
        subjectId: 'spelling',
        durationSec: 180,
        sizeBytes: full180sBytes,
      }),
    })
  );
  assert.equal(upOk.status, 200);

  // Over 4.5 MB rejected on both client and server (413)
  const overLimitBytes = 4_600_000;
  const clientTooLarge = validateLocalRecordingBeforeUpload({
    blob: makeWebmBlob(overLimitBytes),
    durationSec: 180,
    mimeType: 'audio/webm',
  });
  assert.equal(clientTooLarge.valid, false);
  if (!clientTooLarge.valid) {
    assert.equal(clientTooLarge.code, 'PAYLOAD_TOO_LARGE');
  }

  const upTooLarge = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeFormData({
        day: 10,
        subjectId: 'spelling',
        durationSec: 180,
        sizeBytes: overLimitBytes,
      }),
    })
  );
  assert.equal(upTooLarge.status, 413);
});

test('Audit Fix 5: Logical 1s minimum recording duration blocks sub-second/empty clips without rejecting valid >= 1s recordings', async () => {
  assert.equal(CLIENT_MIN_RECORDING_DURATION_SECONDS, 1);

  // Verify SpellingLessonView no longer clamps duration up to 0.5 artificially
  const spellingSrc = fs.readFileSync('src/components/SpellingLessonView.tsx', 'utf8');
  assert.equal(spellingSrc.includes('Math.max(\n          0.5,'), false);
  assert.equal(spellingSrc.includes('Math.max(0.5,'), false);

  // Client rejects sub-second clips (0.4s, 0.99s) & empty blobs
  for (const dur of [0, 0.4, 0.99]) {
    const res = validateLocalRecordingBeforeUpload({
      blob: makeWebmBlob(128),
      durationSec: dur,
      mimeType: 'audio/webm',
    });
    assert.equal(res.valid, false, `Duration ${dur}s must be rejected on client`);
  }
  const emptyRes = validateLocalRecordingBeforeUpload({
    blob: new Blob([], { type: 'audio/webm' }),
    durationSec: 3,
    mimeType: 'audio/webm',
  });
  assert.equal(emptyRes.valid, false);

  // Client accepts >= 1s (1.0s, 1.2s, 180s)
  for (const dur of [1, 1.2, 180]) {
    const res = validateLocalRecordingBeforeUpload({
      blob: makeWebmBlob(128),
      durationSec: dur,
      mimeType: 'audio/webm',
    });
    assert.equal(res.valid, true, `Duration ${dur}s must be accepted on client`);
  }

  // Server upload handler rejects < 1s (400) and accepts >= 1s (200)
  const { db } = createMockDb(makeBaseDocs([5, 10]));
  const uploadHandler = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenStudent('1001', 'honey'),
    getAdminDb: () => db,
    uploadRecordingObject: async (args) => ({
      bucket: 'student-recordings',
      objectPath: args.objectPath,
      fullKey: `student-recordings/${args.objectPath}`,
      sizeBytes: args.data.byteLength,
      contentType: args.contentType,
    }),
  });

  const shortUpload = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeFormData({ day: 5, subjectId: 'spelling', durationSec: 0.75 }),
    })
  );
  assert.equal(shortUpload.status, 400);

  const validShortUpload = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeFormData({ day: 5, subjectId: 'spelling', durationSec: 1 }),
    })
  );
  assert.equal(validShortUpload.status, 200);
});

test('Audit Fix 6: Duplicate identical review decision does NOT duplicate reviewHistory, while transitions & note changes append cleanly', async () => {
  const docs = makeBaseDocs([5]);
  docs['submissions/1001_5_spelling'] = {
    studentId: '1001',
    authUid: 'stu_uid_1001',
    classroomId: 'honey',
    day: 5,
    subjectId: 'spelling',
    status: 'pending_review',
    spellingLocked: true,
    lastAttemptNumber: 1,
    recordingMeta: {
      bucket: 'student-recordings',
      storagePath: 'classrooms/honey/students/1001/days/day_5/subjects/spelling/attempt_1.webm',
      mimeType: 'audio/webm',
      sizeBytes: 2400,
      durationSec: 14,
      sha256: 'd'.repeat(64),
      uploadedAt: '2026-12-20T07:00:00.000Z',
      uploadedByUid: 'stu_uid_1001',
      uploadedByRole: 'student',
    },
    attempts: [
      {
        attemptNumber: 1,
        storagePath: 'classrooms/honey/students/1001/days/day_5/subjects/spelling/attempt_1.webm',
        mimeType: 'audio/webm',
        sizeBytes: 2400,
        durationSec: 14,
        sha256: 'd'.repeat(64),
        uploadedAt: '2026-12-20T07:00:00.000Z',
      },
    ],
  };

  const { db, store } = createMockDb(docs);
  const reviewHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      tokenTeacher('uid_yasmin', 'teacher_yasmin', ['train', 'honey'], ['noor', 'spelling']),
    getAdminDb: () => db,
  });

  // 1) Initial review: needs_practice -> reviewHistory length becomes 1
  const r1 = await reviewHandler(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 5,
        subjectId: 'spelling',
        decision: 'needs_practice',
        teacherNote: 'راجعي مد الألف',
      }),
    })
  );
  assert.equal(r1.status, 200);
  assert.equal((store.get('submissions/1001_5_spelling')?.reviewHistory as unknown[]).length, 1);

  // 2) Resend EXACT SAME decision + note on Attempt 1 -> reviewHistory stays 1 (idempotent!)
  const r2 = await reviewHandler(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 5,
        subjectId: 'spelling',
        decision: 'needs_practice',
        teacherNote: 'راجعي مد الألف',
      }),
    })
  );
  assert.equal(r2.status, 200);
  assert.equal((store.get('submissions/1001_5_spelling')?.reviewHistory as unknown[]).length, 1);

  // 3) Change decision on Attempt 1 -> mastered (length becomes 2)
  const r3 = await reviewHandler(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 5,
        subjectId: 'spelling',
        decision: 'mastered',
      }),
    })
  );
  assert.equal(r3.status, 200);
  const b3 = (await r3.json()) as { alreadyApproved: boolean; starsAwarded: number };
  assert.equal(b3.alreadyApproved, false);
  assert.equal(b3.starsAwarded, 0);
  assert.equal((store.get('submissions/1001_5_spelling')?.reviewHistory as unknown[]).length, 2);

  // 4) Resend identical mastered (empty note -> default note) -> stays 2 and alreadyApproved=true
  const r4 = await reviewHandler(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 5,
        subjectId: 'spelling',
        decision: 'mastered',
      }),
    })
  );
  assert.equal(r4.status, 200);
  const b4 = (await r4.json()) as { alreadyApproved: boolean; starsAwarded: number };
  assert.equal(b4.alreadyApproved, true);
  assert.equal(b4.starsAwarded, 0);
  assert.equal((store.get('submissions/1001_5_spelling')?.reviewHistory as unknown[]).length, 2);
  assert.equal((store.get('submissions/1001_5_spelling')?.attempts as unknown[]).length, 1);
  assert.equal(store.get('students/1001')?.stars, 10);

  // Verify App.tsx optimistic state mirrors duplicate check
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');
  assert.ok(appSrc.includes('isDuplicateOptimisticReview'));
});
