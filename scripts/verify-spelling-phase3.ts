import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { Firestore } from 'firebase-admin/firestore';
import { createRecordingsSignedUrlHandler } from '../netlify/functions/recordings-signed-url.ts';
import { createRecordingsUploadHandler } from '../netlify/functions/recordings-upload.ts';
import {
  APPROVED_TEACHERS,
  createSupervisorTeachersHandler,
} from '../netlify/functions/supervisor-teachers.ts';
import { createTasksReviewHandler } from '../netlify/functions/tasks-review.ts';
import { createTasksSubmitHandler } from '../netlify/functions/tasks-submit.ts';
import { createTasksSubmitManualHandler } from '../netlify/functions/tasks-submit-manual.ts';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { SpellingLessonView } from '../src/components/SpellingLessonView.tsx';
import { SupervisorDashboard } from '../src/components/SupervisorDashboard.tsx';
import { TeacherDashboard } from '../src/components/TeacherDashboard.tsx';
import { STAFF_ACCOUNTS, SUBJECTS } from '../src/data/academyData.ts';
import { createRecordingService } from '../src/services/recordingService.ts';
import {
  computeAllSpellingDaysStats,
  computeClassroomReportSummary,
  computeSpellingDayStats,
} from '../src/services/staffFirestoreService.ts';
import {
  buildStudentRecordFromFirestore,
  getUnseenSpellingNotifications,
} from '../src/services/studentFirestoreService.ts';
import type {
  ClassroomId,
  DailyTasksMap,
  StaffAccount,
  StudentRecord,
  TeacherUserSummary,
} from '../src/types/academy.ts';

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
        where(field: string, _op: string, val: unknown) {
          const queryFn = async (limitN?: number) => {
            const matches: Array<{
              id: string;
              data: () => Record<string, unknown>;
            }> = [];
            for (const [docPath, data] of store.entries()) {
              if (!docPath.startsWith(`${colName}/`)) continue;
              if (data[field] === val) {
                matches.push({
                  id: docPath.slice(colName.length + 1),
                  data: () => structuredClone(data),
                });
              }
            }
            const sliced =
              typeof limitN === 'number' ? matches.slice(0, limitN) : matches;
            return {
              empty: sliced.length === 0,
              docs: sliced,
            };
          };
          return {
            limit(n: number) {
              return { get: () => queryFn(n) };
            },
            get: () => queryFn(),
          };
        },
      };
    },
    batch() {
      const ops: Array<() => void> = [];
      return {
        create(ref: { path: string }, data: Record<string, unknown>) {
          ops.push(() => {
            store.set(ref.path, structuredClone(data));
          });
        },
        update(ref: { path: string }, data: Record<string, unknown>) {
          ops.push(() => {
            const cur = store.get(ref.path) ?? {};
            store.set(ref.path, { ...cur, ...structuredClone(data) });
          });
        },
        set(
          ref: { path: string },
          data: Record<string, unknown>,
          options?: { merge?: boolean }
        ) {
          ops.push(() => {
            if (options?.merge && store.has(ref.path)) {
              store.set(ref.path, {
                ...store.get(ref.path)!,
                ...structuredClone(data),
              });
            } else {
              store.set(ref.path, structuredClone(data));
            }
          });
        },
        async commit() {
          for (const op of ops) op();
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

function createFakeAdminAuth(
  initialUsers: Array<{
    uid: string;
    email: string;
    disabled?: boolean;
    customClaims?: Record<string, unknown>;
  }>
) {
  const users = new Map(initialUsers.map((u) => [u.uid, structuredClone(u)]));
  let createUserCalls = 0;
  let updateUserCalls = 0;
  return {
    users,
    getCreateUserCalls: () => createUserCalls,
    getUpdateUserCalls: () => updateUserCalls,
    auth: {
      async getUser(uid: string) {
        const u = users.get(uid);
        if (!u) {
          const err = new Error('not found') as Error & { code?: string };
          err.code = 'auth/user-not-found';
          throw err;
        }
        return structuredClone(u);
      },
      async setCustomUserClaims(uid: string, claims: Record<string, unknown>) {
        const u = users.get(uid);
        if (!u) throw new Error('not found');
        u.customClaims = structuredClone(claims);
      },
      async createUser() {
        createUserCalls++;
        throw new Error('createUser should not be called');
      },
      async updateUser() {
        updateUserCalls++;
      },
    },
  };
}

function makeFakeAudioBlob(byteSeed = 0x11): Blob {
  // Valid WebM EBML header bytes: 0x1A, 0x45, 0xDF, 0xA3
  const bytes = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, byteSeed, 0x22, 0x33, 0x44]);
  return new Blob([bytes], { type: 'audio/webm' });
}

function makeRecordingFormData(params: {
  day: number;
  subjectId: string;
  durationSec?: number;
  seed?: number;
}): FormData {
  const fd = new FormData();
  fd.append('day', String(params.day));
  fd.append('subjectId', params.subjectId);
  fd.append('durationSec', String(params.durationSec ?? 8));
  fd.append(
    'file',
    makeFakeAudioBlob(params.seed ?? 0x11),
    `spelling_day_${params.day}.webm`
  );
  return fd;
}

function makeStudent(
  id: string,
  classroomId: ClassroomId,
  overrides: Partial<StudentRecord> = {}
): StudentRecord {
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
    id,
    authUid: `student_uid_${id}`,
    name: `طفل ${id}`,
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
    currentDay: 1,
    days,
    ...overrides,
  };
}

function createBaseAcademyDocs(): Record<string, Record<string, unknown>> {
  return {
    'academySettings/spelling': {
      maxOpenDay: 1,
      openedDays: [1],
      updatedAt: '2026-12-15T00:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
    'users/sup_uid_1': {
      role: 'supervisor',
      active: true,
      staffId: 'supervisor_ruqayyah',
      name: 'أ. رقية أحمد',
      claimsVersion: 1,
    },
    'users/uid_yasmin': {
      role: 'teacher',
      active: true,
      staffId: 'teacher_yasmin',
      name: 'أ. ياسمين بادبيان',
      title: 'معلمة لغتي ونور البيان والتهجي',
      claimsVersion: 1,
      classrooms: ['train', 'honey'],
      subjects: ['noor', 'spelling'],
    },
    'users/uid_majida': {
      role: 'teacher',
      active: true,
      staffId: 'teacher_majida',
      name: 'أ. مجيدة باجمعان',
      title: 'معلمة لغتي ونور البيان والتهجي',
      claimsVersion: 1,
      classrooms: ['fun', 'ocean'],
      subjects: ['noor', 'spelling'],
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
      name: 'بطل العسل',
      classroomId: 'honey',
      stars: 4,
      badges: [],
      currentDay: 1,
    },
    'users/student_uid_2001': {
      role: 'student',
      active: true,
      studentId: '2001',
      classroomId: 'ocean',
    },
    'students/2001': {
      id: '2001',
      authUid: 'student_uid_2001',
      name: 'بطل المحيط',
      classroomId: 'ocean',
      stars: 4,
      badges: [],
      currentDay: 1,
    },
    'users/student_uid_3001': {
      role: 'student',
      active: true,
      studentId: '3001',
      classroomId: 'fun',
    },
    'students/3001': {
      id: '3001',
      authUid: 'student_uid_3001',
      name: 'بطلة المرح',
      classroomId: 'fun',
      stars: 4,
      badges: [],
      currentDay: 1,
    },
    'users/student_uid_4001': {
      role: 'student',
      active: true,
      studentId: '4001',
      classroomId: 'train',
    },
    'students/4001': {
      id: '4001',
      authUid: 'student_uid_4001',
      name: 'بطل القطار',
      classroomId: 'train',
      stars: 4,
      badges: [],
      currentDay: 1,
    },
  };
}

function tokenForStudent(studentId: string, classroomId: ClassroomId): DecodedIdToken {
  return {
    uid: `student_uid_${studentId}`,
    role: 'student',
    studentId,
    classroomId,
  } as unknown as DecodedIdToken;
}

function tokenForTeacher(
  uid: string,
  staffId: string,
  classrooms: ClassroomId[],
  subjects: string[],
  claimsVersion = 1
): DecodedIdToken {
  return {
    uid,
    role: 'teacher',
    staffId,
    classrooms,
    subjects,
    claimsVersion,
  } as unknown as DecodedIdToken;
}

function tokenForSupervisor(): DecodedIdToken {
  return {
    uid: 'sup_uid_1',
    role: 'supervisor',
    staffId: 'supervisor_ruqayyah',
    claimsVersion: 1,
  } as unknown as DecodedIdToken;
}

test('Test 1: Student Spelling upload + submit locks task, blocks re-upload/resubmit (409), and awards 0 stars', async () => {
  const { db, store } = createMockDb(createBaseAcademyDocs());
  let deletedCount = 0;

  const uploadHandler = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
    uploadRecordingObject: async (args) => ({
      bucket: 'student-recordings',
      objectPath: args.objectPath,
      fullKey: `student-recordings/${args.objectPath}`,
      sizeBytes: args.data.byteLength,
      contentType: args.contentType,
    }),
    deleteRecordingObject: async (args) => {
      deletedCount++;
      return {
        bucket: 'student-recordings',
        objectPath: args.objectPath,
        deleted: true,
      };
    },
  });

  const manualHandler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
  });

  // 1) Upload recording for opened Day 1
  const upRes = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeRecordingFormData({ day: 1, subjectId: 'spelling', seed: 0x51 }),
    })
  );
  assert.equal(upRes.status, 200);
  const upBody = (await upRes.json()) as {
    uploaded: boolean;
    attemptNumber: number;
    starsAwarded: number;
  };
  assert.equal(upBody.uploaded, true);
  assert.equal(upBody.attemptNumber, 1);
  assert.equal(upBody.starsAwarded, 0);

  // 2) Submit Spelling Day 1 -> becomes pending_review and locked
  const subRes = await manualHandler(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        subjectId: 'spelling',
        submission: { confirmedComplete: true },
      }),
    })
  );
  assert.equal(subRes.status, 200);
  const subBody = (await subRes.json()) as {
    submitted: boolean;
    status: string;
    starsAwarded: number;
    totalStars: number;
  };
  assert.equal(subBody.submitted, true);
  assert.equal(subBody.status, 'pending_review');
  assert.equal(subBody.starsAwarded, 0);
  assert.equal(subBody.totalStars, 4);

  const subDoc = store.get('submissions/1001_1_spelling');
  assert.equal(subDoc?.spellingLocked, true);
  assert.equal(subDoc?.lastAttemptNumber, 1);
  assert.equal(Array.isArray(subDoc?.attempts), true);
  assert.equal((subDoc?.attempts as Array<unknown>).length, 1);

  // 3) Locked upload is rejected (409) and delete is never called
  const blockedUpRes = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeRecordingFormData({ day: 1, subjectId: 'spelling', seed: 0x52 }),
    })
  );
  assert.equal(blockedUpRes.status, 409);

  // 4) Locked re-submit is rejected (409)
  const blockedSubRes = await manualHandler(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        subjectId: 'spelling',
        submission: { confirmedComplete: true },
      }),
    })
  );
  assert.equal(blockedSubRes.status, 409);
  assert.equal(deletedCount, 0);
});

test('Test 2: Pre-submit local recording stays strictly in memory until upload + Firestore confirm', async () => {
  let cloudUploadCalls = 0;
  let revokedCount = 0;
  let createdCount = 0;

  const svc = createRecordingService({
    uploadStudentRecording: async () => {
      cloudUploadCalls++;
      return {
        uploaded: true,
        deduplicated: false,
        replacedPrevious: false,
        starsAwarded: 0,
        submissionId: '1001_1_spelling',
        attemptNumber: 1,
        recording: {
          bucket: 'student-recordings',
          mimeType: 'audio/mp4',
          sizeBytes: 200,
          durationSec: 6,
          sha256: 'abc123',
          uploadedAt: '2026-12-15T00:00:00Z',
          hasRecording: true,
        },
      };
    },
    confirmMetadataSaved: async () => true,
    createObjectUrl: () => `blob:mem/${++createdCount}`,
    revokeObjectUrl: () => {
      revokedCount++;
    },
  });

  // Attempt 1 saved in memory (no upload yet)
  const pending1 = svc.savePendingRecording({
    studentId: '1001',
    day: 1,
    subjectId: 'spelling',
    blob: makeFakeAudioBlob(0x01),
    durationSec: 6,
    mimeType: 'audio/mp4',
  });
  assert.equal(pending1.previewUrl, 'blob:mem/1');
  assert.equal(cloudUploadCalls, 0);

  // Child deletes local recording before sending
  svc.clearPendingRecording('1001', 1, 'spelling');
  assert.equal(revokedCount, 1);
  assert.equal(svc.getPendingRecording('1001', 1, 'spelling'), null);
  assert.equal(cloudUploadCalls, 0);

  // Child re-records locally before sending
  const pending2 = svc.savePendingRecording({
    studentId: '1001',
    day: 1,
    subjectId: 'spelling',
    blob: makeFakeAudioBlob(0x02),
    durationSec: 9,
    mimeType: 'audio/mp4',
  });
  assert.equal(pending2.previewUrl, 'blob:mem/2');
  assert.equal(cloudUploadCalls, 0);

  // Only on explicit submit does upload execute and local preview clean up
  const uploadRes = await svc.uploadPendingRecording({
    studentId: '1001',
    classroomId: 'honey',
    day: 1,
    subjectId: 'spelling',
    pending: pending2,
  });
  assert.equal(uploadRes.uploaded, true);
  assert.equal(cloudUploadCalls, 1);
  assert.equal(revokedCount, 2);
  assert.equal(svc.getPendingRecording('1001', 1, 'spelling'), null);
});

test('Test 3 & 4: Teacher 3-way evaluation, preserved attempts & history, zero deletion, and attempt playback', async () => {
  const { db, store } = createMockDb(createBaseAcademyDocs());
  let deleteCalls = 0;

  const uploadHandler = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
    uploadRecordingObject: async (args) => ({
      bucket: 'student-recordings',
      objectPath: args.objectPath,
      fullKey: `student-recordings/${args.objectPath}`,
      sizeBytes: args.data.byteLength,
      contentType: args.contentType,
    }),
    deleteRecordingObject: async (args) => {
      deleteCalls++;
      return {
        bucket: 'student-recordings',
        objectPath: args.objectPath,
        deleted: true,
      };
    },
  });

  const submitHandler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
  });

  const teacherReviewHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      tokenForTeacher('uid_yasmin', 'teacher_yasmin', ['train', 'honey'], ['noor', 'spelling']),
    getAdminDb: () => db,
  });

  // Upload Attempt 1 & Submit
  const up1Res = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeRecordingFormData({ day: 1, subjectId: 'spelling', seed: 0x11 }),
    })
  );
  assert.equal(up1Res.status, 200);
  const sub1Res = await submitHandler(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        subjectId: 'spelling',
        submission: { confirmedComplete: true },
      }),
    })
  );
  assert.equal(sub1Res.status, 200);

  // Teacher evaluates as needs_practice -> stays LOCKED, stars unchanged
  const npRes = await teacherReviewHandler(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 1,
        subjectId: 'spelling',
        decision: 'needs_practice',
        teacherNote: 'أحسنت، تدربي على مد الألف',
      }),
    })
  );
  assert.equal(npRes.status, 200);
  const npBody = (await npRes.json()) as {
    status: string;
    spellingEvaluation: string;
    starsAwarded: number;
  };
  assert.equal(npBody.status, 'needs_practice');
  assert.equal(npBody.spellingEvaluation, 'needs_practice');
  assert.equal(npBody.starsAwarded, 0);
  assert.equal(store.get('submissions/1001_1_spelling')?.spellingLocked, true);

  // Upload still blocked under needs_practice
  const blockedWhileNP = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeRecordingFormData({ day: 1, subjectId: 'spelling', seed: 0x22 }),
    })
  );
  assert.equal(blockedWhileNP.status, 409);

  // Teacher requests re_record -> UNLOCKS for Attempt 2 while keeping Attempt 1 forever
  const rrRes = await teacherReviewHandler(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 1,
        subjectId: 'spelling',
        decision: 're_record',
        teacherNote: 'أعيدي تسجيل الكلمات ببطء',
      }),
    })
  );
  assert.equal(rrRes.status, 200);
  const afterRR = store.get('submissions/1001_1_spelling');
  assert.equal(afterRR?.status, 're_record_requested');
  assert.equal(afterRR?.spellingLocked, false);

  // Student uploads Attempt 2 & Re-submits
  const up2Res = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeRecordingFormData({ day: 1, subjectId: 'spelling', seed: 0x33 }),
    })
  );
  assert.equal(up2Res.status, 200);
  const up2Body = (await up2Res.json()) as { attemptNumber: number };
  assert.equal(up2Body.attemptNumber, 2);

  const sub2Res = await submitHandler(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        subjectId: 'spelling',
        submission: { confirmedComplete: true },
      }),
    })
  );
  assert.equal(sub2Res.status, 200);

  // Teacher marks Attempt 2 as mastered
  const masterRes = await teacherReviewHandler(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 1,
        subjectId: 'spelling',
        decision: 'mastered',
        teacherNote: 'قراءة متقنة وممتازة!',
      }),
    })
  );
  assert.equal(masterRes.status, 200);
  assert.equal(deleteCalls, 0);
  assert.equal(store.get('students/1001')?.stars, 4);

  const finalSub = store.get('submissions/1001_1_spelling');
  const attempts = finalSub?.attempts as Array<Record<string, unknown>>;
  const history = finalSub?.reviewHistory as Array<Record<string, unknown>>;
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].attemptNumber, 1);
  assert.equal(attempts[0].evaluation, 're_record');
  assert.equal(attempts[1].attemptNumber, 2);
  assert.equal(attempts[1].evaluation, 'mastered');
  assert.equal(history.length, 3);

  // Signed URL can fetch Attempt 1 AND Attempt 2 separately
  const signedPaths: string[] = [];
  const signedUrlHandler = createRecordingsSignedUrlHandler({
    verifyBearerToken: async () =>
      tokenForTeacher('uid_yasmin', 'teacher_yasmin', ['train', 'honey'], ['noor', 'spelling']),
    getAdminDb: () => db,
    createSignedPlaybackUrl: async ({ objectPath, expiresInSeconds }) => {
      signedPaths.push(objectPath);
      return {
        bucket: 'student-recordings',
        objectPath,
        signedUrl: `https://signed.example.test/${objectPath}`,
        expiresInSeconds: expiresInSeconds ?? 120,
      };
    },
  });

  const url1Res = await signedUrlHandler(
    new Request('https://example.test/api/recordings-signed-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 1,
        subjectId: 'spelling',
        attemptNumber: 1,
      }),
    })
  );
  assert.equal(url1Res.status, 200);
  const url2Res = await signedUrlHandler(
    new Request('https://example.test/api/recordings-signed-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 1,
        subjectId: 'spelling',
        attemptNumber: 2,
      }),
    })
  );
  assert.equal(url2Res.status, 200);
  assert.ok(signedPaths[0].includes('attempt_1_'));
  assert.ok(signedPaths[1].includes('attempt_2_'));

  // Child notifications & student mapper strip storagePath and surface unseen notification
  const mappedStudent = buildStudentRecordFromFirestore({
    uid: 'student_uid_1001',
    studentId: '1001',
    studentData: store.get('students/1001')!,
    submissionsDocs: [finalSub!],
  });
  assert.equal((mappedStudent.days[1].spelling.attempts?.[0] as unknown as Record<string, unknown>)?.storagePath, undefined);
  const unseen = getUnseenSpellingNotifications(mappedStudent, {});
  assert.equal(unseen.length, 1);
  assert.equal(unseen[0].evaluation, 'mastered');
  assert.equal(unseen[0].teacherNote, 'قراءة متقنة وممتازة!');
});

test('Test 5: Static audit confirms zero Cron, scheduled cleanup, or 15-day TTL deletion rules', () => {
  const roots = ['netlify/functions', 'src'];
  const forbiddenPatterns = [
    /schedule\s*\(/i,
    /@netlify\/functions.*schedule/i,
    /15\s*\*\s*24\s*\*\s*60/,
    /cron/i,
  ];
  for (const dir of roots) {
    const absDir = path.resolve(process.cwd(), dir);
    const stack = [absDir];
    while (stack.length > 0) {
      const current = stack.pop()!;
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
          const text = fs.readFileSync(full, 'utf8');
          for (const pat of forbiddenPatterns) {
            assert.equal(
              pat.test(text),
              false,
              `Forbidden cleanup/cron pattern ${pat} matched in ${full}`
            );
          }
        }
      }
    }
  }
});

test('Test 6 & 7: Teacher scopes for أ. ياسمين (train+honey) and أ. مجيدة (fun+ocean) enforced strictly', async () => {
  const docs = createBaseAcademyDocs();
  docs['submissions/1001_1_spelling'] = {
    studentId: '1001',
    classroomId: 'honey',
    day: 1,
    subjectId: 'spelling',
    status: 'pending_review',
    spellingLocked: true,
    recordingMeta: {
      bucket: 'student-recordings',
      storagePath: 'honey/1001/day_1/spelling/attempt_1.webm',
      mimeType: 'audio/webm',
      sizeBytes: 100,
      durationSec: 5,
      sha256: 'a1',
      uploadedAt: '2026-12-15T00:00:00Z',
    },
  };
  docs['submissions/2001_1_spelling'] = {
    studentId: '2001',
    classroomId: 'ocean',
    day: 1,
    subjectId: 'spelling',
    status: 'pending_review',
    spellingLocked: true,
    recordingMeta: {
      bucket: 'student-recordings',
      storagePath: 'ocean/2001/day_1/spelling/attempt_1.webm',
      mimeType: 'audio/webm',
      sizeBytes: 100,
      durationSec: 5,
      sha256: 'a2',
      uploadedAt: '2026-12-15T00:00:00Z',
    },
  };
  docs['submissions/3001_1_spelling'] = {
    studentId: '3001',
    classroomId: 'fun',
    day: 1,
    subjectId: 'spelling',
    status: 'pending_review',
    spellingLocked: true,
    recordingMeta: {
      bucket: 'student-recordings',
      storagePath: 'fun/3001/day_1/spelling/attempt_1.webm',
      mimeType: 'audio/webm',
      sizeBytes: 100,
      durationSec: 5,
      sha256: 'a3',
      uploadedAt: '2026-12-15T00:00:00Z',
    },
  };
  docs['submissions/4001_1_spelling'] = {
    studentId: '4001',
    classroomId: 'train',
    day: 1,
    subjectId: 'spelling',
    status: 'pending_review',
    spellingLocked: true,
    recordingMeta: {
      bucket: 'student-recordings',
      storagePath: 'train/4001/day_1/spelling/attempt_1.webm',
      mimeType: 'audio/webm',
      sizeBytes: 100,
      durationSec: 5,
      sha256: 'a4',
      uploadedAt: '2026-12-15T00:00:00Z',
    },
  };

  const { db } = createMockDb(docs);

  const yasminReview = createTasksReviewHandler({
    verifyBearerToken: async () =>
      tokenForTeacher('uid_yasmin', 'teacher_yasmin', ['train', 'honey'], ['noor', 'spelling']),
    getAdminDb: () => db,
  });

  // Yasmin allowed on train & honey
  assert.equal(
    (
      await yasminReview(
        new Request('https://example.test/api/tasks-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: '1001',
            day: 1,
            subjectId: 'spelling',
            decision: 'mastered',
          }),
        })
      )
    ).status,
    200
  );
  assert.equal(
    (
      await yasminReview(
        new Request('https://example.test/api/tasks-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: '4001',
            day: 1,
            subjectId: 'spelling',
            decision: 'mastered',
          }),
        })
      )
    ).status,
    200
  );
  // Yasmin rejected (403) on ocean & fun
  assert.equal(
    (
      await yasminReview(
        new Request('https://example.test/api/tasks-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: '2001',
            day: 1,
            subjectId: 'spelling',
            decision: 'mastered',
          }),
        })
      )
    ).status,
    403
  );
  assert.equal(
    (
      await yasminReview(
        new Request('https://example.test/api/tasks-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: '3001',
            day: 1,
            subjectId: 'spelling',
            decision: 'mastered',
          }),
        })
      )
    ).status,
    403
  );

  const majidaReview = createTasksReviewHandler({
    verifyBearerToken: async () =>
      tokenForTeacher('uid_majida', 'teacher_majida', ['fun', 'ocean'], ['noor', 'spelling']),
    getAdminDb: () => db,
  });

  // Majida allowed on fun & ocean
  assert.equal(
    (
      await majidaReview(
        new Request('https://example.test/api/tasks-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: '2001',
            day: 1,
            subjectId: 'spelling',
            decision: 'needs_practice',
          }),
        })
      )
    ).status,
    200
  );
  assert.equal(
    (
      await majidaReview(
        new Request('https://example.test/api/tasks-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: '3001',
            day: 1,
            subjectId: 'spelling',
            decision: 'needs_practice',
          }),
        })
      )
    ).status,
    200
  );
  // Majida rejected (403) on honey & train
  assert.equal(
    (
      await majidaReview(
        new Request('https://example.test/api/tasks-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: '1001',
            day: 1,
            subjectId: 'spelling',
            decision: 'mastered',
          }),
        })
      )
    ).status,
    403
  );
  assert.equal(
    (
      await majidaReview(
        new Request('https://example.test/api/tasks-review', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            studentId: '4001',
            day: 1,
            subjectId: 'spelling',
            decision: 'mastered',
          }),
        })
      )
    ).status,
    403
  );

  // Also verify APPROVED_TEACHERS & STAFF_ACCOUNTS match exact scope
  const yasminCfg = APPROVED_TEACHERS.find((t) => t.id === 'teacher_yasmin');
  const majidaCfg = APPROVED_TEACHERS.find((t) => t.id === 'teacher_majida');
  assert.deepEqual(yasminCfg?.subjects, ['noor', 'spelling']);
  assert.deepEqual(yasminCfg?.classrooms, ['train', 'honey']);
  assert.deepEqual(majidaCfg?.subjects, ['noor', 'spelling']);
  assert.deepEqual(majidaCfg?.classrooms, ['fun', 'ocean']);

  const supCfg = STAFF_ACCOUNTS.find((s) => s.role === 'supervisor');
  assert.ok(supCfg?.subjects.includes('spelling'));
});

test('Test 8: Supervisor sync_claims updates existing teacher Claims & Firestore without creating new account or touching password', async () => {
  const docs = createBaseAcademyDocs();
  // Simulate existing teacher_majida in production who only had ['noor'] before Phase 3
  docs['users/uid_majida'] = {
    role: 'teacher',
    active: true,
    staffId: 'teacher_majida',
    name: 'أ. مجيدة باجمعان',
    title: 'معلمة نور البيان',
    claimsVersion: 2,
    classrooms: ['fun', 'ocean'],
    subjects: ['noor'],
  };

  const { db, store } = createMockDb(docs);
  const fakeAuth = createFakeAdminAuth([
    {
      uid: 'uid_majida',
      email: 'majida@academy.test',
      disabled: false,
      customClaims: {
        role: 'teacher',
        staffId: 'teacher_majida',
        classrooms: ['fun', 'ocean'],
        subjects: ['noor'],
        claimsVersion: 2,
      },
    },
  ]);

  const supHandler = createSupervisorTeachersHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => db,
    verifyBearerToken: async () => tokenForSupervisor(),
  });

  // 1) Forbidden client field rejected (400)
  const forbiddenRes = await supHandler(
    new Request('https://example.test/api/supervisor-teachers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'sync_claims',
        staffId: 'teacher_majida',
        subjects: ['quran', 'english'],
      }),
    })
  );
  assert.equal(forbiddenRes.status, 400);

  // 2) Non-supervisor rejected (403)
  const teacherCallerHandler = createSupervisorTeachersHandler({
    getAdminAuth: () => fakeAuth.auth as never,
    getAdminDb: () => db,
    verifyBearerToken: async () =>
      tokenForTeacher('uid_majida', 'teacher_majida', ['fun', 'ocean'], ['noor']),
  });
  const nonSupRes = await teacherCallerHandler(
    new Request('https://example.test/api/supervisor-teachers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync_claims', staffId: 'teacher_majida' }),
    })
  );
  assert.equal(nonSupRes.status, 403);

  // 3) Valid supervisor sync_claims succeeds
  const syncRes = await supHandler(
    new Request('https://example.test/api/supervisor-teachers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'sync_claims', staffId: 'teacher_majida' }),
    })
  );
  assert.equal(syncRes.status, 200);
  const body = (await syncRes.json()) as {
    synced: boolean;
    claimsVersion: number;
    subjects: string[];
    classrooms: string[];
  };
  assert.equal(body.synced, true);
  assert.equal(body.claimsVersion, 3);
  assert.deepEqual(body.subjects, ['noor', 'spelling']);
  assert.deepEqual(body.classrooms, ['fun', 'ocean']);

  assert.equal(fakeAuth.getCreateUserCalls(), 0);
  assert.equal(fakeAuth.getUpdateUserCalls(), 0);
  assert.deepEqual(fakeAuth.users.get('uid_majida')?.customClaims?.subjects, [
    'noor',
    'spelling',
  ]);
  assert.equal(store.get('users/uid_majida')?.claimsVersion, 3);
  assert.deepEqual(store.get('users/uid_majida')?.subjects, ['noor', 'spelling']);
});

test('Test 9: Student cannot review Spelling (403) or read/play another student recording (403)', async () => {
  const docs = createBaseAcademyDocs();
  docs['submissions/2001_1_spelling'] = {
    studentId: '2001',
    classroomId: 'ocean',
    day: 1,
    subjectId: 'spelling',
    status: 'pending_review',
    recordingMeta: {
      bucket: 'student-recordings',
      storagePath: 'ocean/2001/day_1/spelling/attempt_1.webm',
      mimeType: 'audio/webm',
      sizeBytes: 100,
      durationSec: 5,
      sha256: 'a2',
      uploadedAt: '2026-12-15T00:00:00Z',
    },
  };
  const { db } = createMockDb(docs);

  const reviewAsStudent = createTasksReviewHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
  });
  const revRes = await reviewAsStudent(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 1,
        subjectId: 'spelling',
        decision: 'mastered',
      }),
    })
  );
  assert.equal(revRes.status, 403);

  const signedAsOtherStudent = createRecordingsSignedUrlHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
    createSignedPlaybackUrl: async ({ objectPath, expiresInSeconds }) => ({
      bucket: 'student-recordings',
      objectPath,
      signedUrl: 'https://should-never-issue.test',
      expiresInSeconds: expiresInSeconds ?? 120,
    }),
  });
  const urlRes = await signedAsOtherStudent(
    new Request('https://example.test/api/recordings-signed-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '2001',
        day: 1,
        subjectId: 'spelling',
      }),
    })
  );
  assert.equal(urlRes.status, 403);
});

test('Test 10: computeSpellingDayStats sums exclusively to totalStudents across all days & classrooms, and UI renders cleanly', () => {
  const s1 = makeStudent('1001', 'honey');
  s1.days[1].spelling = { status: 'pending_review' };

  const s2 = makeStudent('2001', 'ocean');
  s2.days[1].spelling = { status: 'teacher_approved', spellingEvaluation: 'mastered' };

  const s3 = makeStudent('3001', 'fun');
  s3.days[1].spelling = { status: 'needs_practice', spellingEvaluation: 'needs_practice' };

  const s4 = makeStudent('4001', 'train');
  s4.days[1].spelling = { status: 're_record_requested', spellingEvaluation: 're_record' };

  const s5 = makeStudent('4002', 'train');
  // s5 stays not_started

  const allStudents = [s1, s2, s3, s4, s5];
  const day1 = computeSpellingDayStats(allStudents, 1);

  assert.equal(day1.totalStudents, 5);
  assert.equal(day1.pendingReviewCount, 1);
  assert.equal(day1.masteredCount, 1);
  assert.equal(day1.needsPracticeCount, 1);
  assert.equal(day1.reRecordRequestedCount, 1);
  assert.equal(day1.notStartedCount, 1);
  assert.equal(day1.submittedAtLeastOnceCount, 4);
  assert.equal(
    day1.pendingReviewCount +
      day1.masteredCount +
      day1.needsPracticeCount +
      day1.reRecordRequestedCount +
      day1.notStartedCount,
    day1.totalStudents
  );

  const all10 = computeAllSpellingDaysStats(allStudents);
  assert.equal(all10.length, 10);
  for (const d of all10) {
    assert.equal(
      d.pendingReviewCount +
        d.masteredCount +
        d.needsPracticeCount +
        d.reRecordRequestedCount +
        d.notStartedCount,
      allStudents.length
    );
  }

  // Render TeacherDashboard & SupervisorDashboard with Spelling active
  const teacherYasmin: StaffAccount = {
    id: 'teacher_yasmin',
    name: 'أ. ياسمين بادبيان',
    title: 'معلمة لغتي ونور البيان والتهجي',
    role: 'teacher',
    subjects: ['noor', 'spelling'],
    classrooms: ['train', 'honey'],
  };
  const tHtml = renderToStaticMarkup(
    React.createElement(TeacherDashboard, {
      teacher: teacherYasmin,
      students: [s1, s4, s5],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: async () => undefined,
      onLogout: () => undefined,
    })
  );
  assert.ok(tHtml.includes('أ. ياسمين بادبيان'));

  const supAccount: StaffAccount = {
    id: 'supervisor_ruqayyah',
    name: 'أ. رقية أحمد',
    title: 'المشرفة العامة',
    role: 'supervisor',
    subjects: ['english', 'noor', 'quran', 'math', 'spelling'],
    classrooms: ['honey', 'ocean', 'fun', 'train'],
  };
  const teacherSummaries: TeacherUserSummary[] = [
    {
      uid: 'uid_majida',
      staffId: 'teacher_majida',
      name: 'أ. مجيدة باجمعان',
      title: 'معلمة لغتي',
      active: true,
      classrooms: ['fun', 'ocean'],
      subjects: ['noor'], // pre-sync state
      claimsVersion: 1,
    },
  ];
  const supHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor: supAccount,
      students: allStudents,
      teachers: teacherSummaries,
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: async () => undefined,
      onLogout: () => undefined,
    })
  );
  assert.ok(supHtml.includes('data-supervisor-tab="spelling"'));
});

test('Test 11: Existing 4 core subjects (Quran, Noor, English, Math) stars and 4-subject ratios remain completely untouched', async () => {
  const s = makeStudent('1001', 'honey');
  s.days[1].english = { status: 'auto_approved', score: 100 };
  s.days[1].noor = { status: 'teacher_approved', awardedTier: 2 };
  s.days[1].quran = { status: 'teacher_approved', awardedTier: 2 };
  s.days[1].math = { status: 'auto_approved', score: 100 };
  // Even when Spelling is mastered, 4-core completion ratio MUST stay 100% (4/4), NEVER 125% (5/4)
  s.days[1].spelling = { status: 'teacher_approved', spellingEvaluation: 'mastered' };

  const rep = computeClassroomReportSummary('honey', [s], 1);
  assert.equal(rep.dayApprovedCount, 4);
  assert.equal(rep.dayTotalTasks, 4);
  assert.equal(rep.dayCompletionPct, 100);
  assert.equal(rep.tenDayApprovedCount, 4);
  assert.equal(rep.tenDayCompletionPct, 10);

  const homeHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: s,
      academySettings: {
        openedDays: [1],
        updatedAt: '2026-12-15T00:00:00.000Z',
        updatedByName: 'أ. رقية أحمد',
      },
      academySettingsLoaded: true,
      onUpdateAvatar: async () => undefined,
      onSelectDay: async () => undefined,
      onSubmitAutoTask: async () => ({
        approved: true,
        status: 'auto_approved' as const,
        score: 100,
        starsAwarded: 2,
        totalStars: 6,
        badges: [],
        feedback: 'ok',
      }),
      onSubmitManualTask: async () => ({
        submitted: true,
        status: 'pending_review' as const,
        starsAwarded: 1,
        totalStars: 5,
        awardedTier: 1,
        masteryVerified: false,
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
          sha256: 'x',
          uploadedAt: '2026-12-15T00:00:00Z',
          hasRecording: true,
        },
      }),
      onLogout: () => undefined,
    })
  );
  assert.ok(homeHtml.includes('إنجاز اليوم: ٤ من ٤ واجبات'));
  assert.ok(homeHtml.includes('١٠٠٪'));
  assert.ok(!homeHtml.includes('١٢٥٪'));
  assert.ok(SUBJECTS.spelling.autoApprove === false);

  // Verify English auto-submit still awards +2 stars cleanly
  const { db, store } = createMockDb(createBaseAcademyDocs());
  const autoHandler = createTasksSubmitHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
  });
  const engRes = await autoHandler(
    new Request('https://example.test/api/tasks-submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day: 1, subjectId: 'english', answer: { letter: 'A' } }),
    })
  );
  assert.equal(engRes.status, 200);
  assert.equal(store.get('students/1001')?.stars, 6);
});

test('Test 12: Completing or mastering Day 1 does NOT auto-unlock Day 2; closed Day 2 upload/submit stay 403', async () => {
  const { db, store } = createMockDb(createBaseAcademyDocs());

  const uploadHandler = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
    uploadRecordingObject: async (args) => ({
      bucket: 'student-recordings',
      objectPath: args.objectPath,
      fullKey: `student-recordings/${args.objectPath}`,
      sizeBytes: args.data.byteLength,
      contentType: args.contentType,
    }),
  });
  const submitHandler = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
  });
  const reviewHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      tokenForTeacher('uid_yasmin', 'teacher_yasmin', ['train', 'honey'], ['noor', 'spelling']),
    getAdminDb: () => db,
  });

  // Complete + master Day 1
  await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeRecordingFormData({ day: 1, subjectId: 'spelling' }),
    })
  );
  await submitHandler(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        subjectId: 'spelling',
        submission: { confirmedComplete: true },
      }),
    })
  );
  await reviewHandler(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '1001',
        day: 1,
        subjectId: 'spelling',
        decision: 'mastered',
      }),
    })
  );

  // academySettings/spelling.maxOpenDay MUST remain 1
  assert.equal(store.get('academySettings/spelling')?.maxOpenDay, 1);

  // Day 2 upload & submit remain forbidden (403)
  const day2Upload = await uploadHandler(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeRecordingFormData({ day: 2, subjectId: 'spelling' }),
    })
  );
  assert.equal(day2Upload.status, 403);

  const day2Submit = await submitHandler(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 2,
        subjectId: 'spelling',
        submission: { confirmedComplete: true },
      }),
    })
  );
  assert.equal(day2Submit.status, 403);

  // SpellingLessonView keeps Day 2 locked
  const html = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('1001', 'honey'),
      academySettings: {
        openedDays: [1],
        updatedAt: '2026-12-15T00:00:00Z',
        updatedByName: 'أ. رقية أحمد',
      },
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.ok(html.includes('data-spelling-day="1" data-day-locked="false"'));
  assert.ok(html.includes('data-spelling-day="2" data-day-locked="true" disabled=""'));
});
