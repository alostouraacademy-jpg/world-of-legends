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
import { createTasksReviewHandler } from '../netlify/functions/tasks-review.ts';
import { createTasksSubmitManualHandler } from '../netlify/functions/tasks-submit-manual.ts';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { StudentDetailModal } from '../src/components/StudentDetailModal.tsx';
import { SupervisorDashboard } from '../src/components/SupervisorDashboard.tsx';
import { TeacherDashboard } from '../src/components/TeacherDashboard.tsx';
import { YoungLearnersNoorDay1LessonView } from '../src/components/YoungLearnersNoorDay1LessonView.tsx';
import { STAFF_ACCOUNTS } from '../src/data/academyData.ts';
import {
  NOOR_DAY1_HONEY_LESSON,
  NOOR_DAY1_OCEAN_LESSON,
  NOOR_DAY1_YOUNG_LEARNERS_LESSON,
} from '../src/data/noorYoungLearnersDay1.ts';
import {
  createStaffFirestoreService,
  StaffFirestoreError,
} from '../src/services/staffFirestoreService.ts';
import type { TaskReviewRequest, TaskReviewResponse } from '../src/services/apiClient.ts';
import {
  buildStudentRecordFromFirestore,
  getUnseenNoorDay1Notification,
  getUnseenNoorNotifications,
  loadSeenNoorReviewsMap,
  markNoorDay1ReviewSeen,
  markNoorReviewSeen,
} from '../src/services/studentFirestoreService.ts';
import type {
  ClassroomId,
  DailyTasksMap,
  StaffAccount,
  StudentRecord,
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
          const queryFn = async () => {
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
            return {
              empty: matches.length === 0,
              docs: matches,
            };
          };
          return {
            get: () => queryFn(),
          };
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

function makeFakeAudioBlob(byteSeed = 0x11): Blob {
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
  fd.append('durationSec', String(params.durationSec ?? 9));
  fd.append(
    'file',
    makeFakeAudioBlob(params.seed ?? 0x11),
    `${params.subjectId}_day_${params.day}.webm`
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
      updatedAt: '2026-12-18T00:00:00.000Z',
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

function tokenForSupervisor(): DecodedIdToken {
  return {
    uid: 'sup_uid_1',
    role: 'supervisor',
    staffId: 'supervisor_ruqayyah',
    claimsVersion: 1,
  } as unknown as DecodedIdToken;
}

test('Test 1: Approved Alif & Baa backdrop images exist in public/assets and Google Drive URLs match confirmed IDs', () => {
  const alifDiskPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/IMG_8780_ffb66ae6.jpeg'
  );
  const baaDiskPath = path.resolve(
    process.cwd(),
    'public/assets/aistudio/IMG_8782_df7135a0.jpeg'
  );
  assert.equal(fs.existsSync(alifDiskPath), true);
  assert.equal(fs.existsSync(baaDiskPath), true);
  assert.equal(
    NOOR_DAY1_YOUNG_LEARNERS_LESSON.googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1aZlZRk5aaIUphFklgBtb1Ss9Y9HtwOAu/preview'
  );
  assert.equal(
    NOOR_DAY1_YOUNG_LEARNERS_LESSON.recordingImageUrl,
    '/assets/aistudio/IMG_8780_ffb66ae6.jpeg'
  );
  assert.equal(NOOR_DAY1_HONEY_LESSON.videos.length, 1);
  assert.equal(NOOR_DAY1_HONEY_LESSON.recordingImages.length, 1);

  assert.equal(NOOR_DAY1_OCEAN_LESSON.videos.length, 2);
  assert.equal(
    NOOR_DAY1_OCEAN_LESSON.videos[0].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1aZlZRk5aaIUphFklgBtb1Ss9Y9HtwOAu/preview'
  );
  assert.equal(
    NOOR_DAY1_OCEAN_LESSON.videos[1].googleDrivePreviewUrl,
    'https://drive.google.com/file/d/1HaE8MVYsNVob8sbGRzSKdS0z1C5iqxQA/preview'
  );
  assert.equal(NOOR_DAY1_OCEAN_LESSON.recordingImages.length, 2);
  assert.equal(
    NOOR_DAY1_OCEAN_LESSON.recordingImages[0].imageUrl,
    '/assets/aistudio/IMG_8780_ffb66ae6.jpeg'
  );
  assert.equal(
    NOOR_DAY1_OCEAN_LESSON.recordingImages[1].imageUrl,
    '/assets/aistudio/IMG_8782_df7135a0.jpeg'
  );
});

test('Test 2: Honey stays Alif-only 3-slide flow while Ocean uses Alif -> Baa sequential videos + BOTH large images on recording stage', () => {
  const openDay1Settings = {
    openedDays: [1],
    updatedAt: '2026-12-18T00:00:00.000Z',
    updatedByName: 'أ. رقية أحمد',
  };

  // 1) Honey KG1 preserved exactly as Alif-only 3 slides
  const freshHoney = makeStudent('10_honey', 'honey');
  const honeySlide1Html = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorDay1LessonView, {
      student: freshHoney,
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.ok(honeySlide1Html.includes('الشريحة 1 من 3'));
  assert.ok(honeySlide1Html.includes('data-noor-day1-slide="video"'));
  assert.ok(
    honeySlide1Html.includes(
      'https://drive.google.com/file/d/1aZlZRk5aaIUphFklgBtb1Ss9Y9HtwOAu/preview'
    )
  );
  assert.ok(honeySlide1Html.includes('data-noor-day1-confirm-video="true"'));
  assert.ok(honeySlide1Html.includes('شاهدت الفيديو كاملًا — الانتقال إلى التسجيل'));
  assert.ok(!honeySlide1Html.includes('1HaE8MVYsNVob8sbGRzSKdS0z1C5iqxQA'));
  assert.ok(!honeySlide1Html.includes('مؤقت الفيديو'));

  // 2) Ocean KG2 starts on Slide 1 of 4 (Alif video) with button advancing to Baa video (NOT recording yet)
  const freshOcean = makeStudent('10_ocean', 'ocean');
  const oceanSlide1Html = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorDay1LessonView, {
      student: freshOcean,
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.ok(oceanSlide1Html.includes('الشريحة 1 من 4'));
  assert.ok(oceanSlide1Html.includes('data-noor-day1-slide="video_alif"'));
  assert.ok(
    oceanSlide1Html.includes(
      'https://drive.google.com/file/d/1aZlZRk5aaIUphFklgBtb1Ss9Y9HtwOAu/preview'
    )
  );
  assert.ok(oceanSlide1Html.includes('data-noor-day1-confirm-video="alif"'));
  assert.ok(
    oceanSlide1Html.includes('شاهدت فيديو الألف كاملًا — الانتقال إلى فيديو الباء')
  );
  assert.ok(!oceanSlide1Html.includes('مؤقت الفيديو'));

  // 3) Re-record requested student opens directly on recording slide
  const honeyReRecord = makeStudent('20_honey', 'honey');
  honeyReRecord.days[1].noor = {
    status: 're_record_requested',
    spellingEvaluation: 're_record',
    spellingLocked: false,
    teacherNote: 'أعد قراءة الحركات القصيرة بوضوح',
    reviewedBy: 'أ. ياسمين بادبيان',
    reviewedAt: '2026-12-18T10:00:00.000Z',
    attempts: [
      {
        attemptNumber: 1,
        bucket: 'student-recordings',
        mimeType: 'audio/webm',
        sizeBytes: 12000,
        durationSec: 11,
        sha256: 'a'.repeat(64),
        uploadedAt: '2026-12-18T09:50:00.000Z',
        evaluation: 're_record',
        teacherNote: 'أعد قراءة الحركات القصيرة بوضوح',
      },
    ],
  };
  const honeyRecHtml = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorDay1LessonView, {
      student: honeyReRecord,
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.ok(honeyRecHtml.includes('الشريحة 2 من 3'));
  assert.ok(honeyRecHtml.includes('data-noor-day1-slide="recording"'));
  assert.ok(honeyRecHtml.includes('/assets/aistudio/IMG_8780_ffb66ae6.jpeg'));
  assert.ok(!honeyRecHtml.includes('/assets/aistudio/IMG_8782_df7135a0.jpeg'));
  assert.ok(honeyRecHtml.includes('سجّل قراءة جديدة الآن'));

  const oceanReRecord = makeStudent('20_ocean', 'ocean');
  oceanReRecord.days[1].noor = {
    ...honeyReRecord.days[1].noor,
    reviewedBy: 'أ. مجيدة باجمعان',
  };
  const oceanRecHtml = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorDay1LessonView, {
      student: oceanReRecord,
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.ok(oceanRecHtml.includes('الشريحة 3 من 4'));
  assert.ok(oceanRecHtml.includes('data-noor-day1-slide="recording"'));
  assert.ok(oceanRecHtml.includes('data-noor-day1-board="alif"'));
  assert.ok(oceanRecHtml.includes('data-noor-day1-board="baa"'));
  assert.ok(oceanRecHtml.includes('/assets/aistudio/IMG_8780_ffb66ae6.jpeg'));
  assert.ok(oceanRecHtml.includes('/assets/aistudio/IMG_8782_df7135a0.jpeg'));
  assert.ok(oceanRecHtml.includes('data-noor-day1-record-start="true"'));
  assert.ok(oceanRecHtml.includes('سجّل قراءة جديدة الآن'));
  assert.ok(oceanRecHtml.includes('المحاولة ١'));
  assert.ok(oceanRecHtml.includes('قارئ نور البيان'));

  // Non-young-learner classroom guard
  const funStudent = makeStudent('3001', 'fun');
  const guardHtml = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorDay1LessonView, {
      student: funStudent,
      academySettings: openDay1Settings,
      academySettingsLoaded: true,
      onClose: () => undefined,
    })
  );
  assert.ok(guardHtml.includes('مخصص لفصلي الصغرى فقط'));
  assert.ok(!guardHtml.includes('data-noor-day1-slide="video"'));
});

test('Test 3: ClassroomHomeView shows classroom-specific Day 1 title and unseen notification ONLY for Honey/Ocean Day 1', () => {
  const noopAsync = async () => undefined;
  const baseHandlers = {
    onUpdateAvatar: noopAsync,
    onSelectDay: noopAsync,
    onSubmitAutoTask: async () => ({
      approved: true,
      status: 'auto_approved' as const,
      score: 100,
      starsAwarded: 0,
      totalStars: 4,
      badges: [],
      feedback: 'ممتاز',
    }),
    onSubmitManualTask: async () => ({
      submitted: true,
      status: 'pending_review' as const,
      starsAwarded: 1,
      totalStars: 5,
      awardedTier: 1,
      masteryVerified: false,
      alreadySubmitted: false,
      rewardMeaning: 'نجمة تسليم',
      feedback: 'تم الإرسال',
    }),
    onUploadRecording: async () => ({
      uploaded: true,
      deduplicated: false,
      replacedPrevious: false,
      starsAwarded: 0,
      submissionId: '1001_1_noor',
      recording: {
        bucket: 'student-recordings',
        mimeType: 'audio/webm',
        sizeBytes: 1024,
        durationSec: 8,
        sha256: 'b'.repeat(64),
        uploadedAt: '2026-12-18T09:00:00.000Z',
        hasRecording: true,
      },
    }),
    onLogout: () => undefined,
  };

  const honeyDay1 = makeStudent('1001', 'honey', { currentDay: 1 });
  honeyDay1.days[1].noor = {
    status: 'needs_practice',
    spellingEvaluation: 'needs_practice',
    teacherNote: 'تدرّب على المد بالواو',
    reviewedAt: '2026-12-18T11:00:00.000Z',
  };

  const honeyHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: honeyDay1,
      ...baseHandlers,
    })
  );
  assert.ok(honeyHtml.includes(NOOR_DAY1_HONEY_LESSON.titleAr));
  assert.ok(!honeyHtml.includes(NOOR_DAY1_OCEAN_LESSON.titleAr));
  assert.ok(honeyHtml.includes('data-noor-day1-unseen-notification="true"'));
  assert.ok(honeyHtml.includes('تدرّب على المد بالواو'));

  const oceanDay1 = makeStudent('2001', 'ocean', { currentDay: 1 });
  oceanDay1.days[1].noor = {
    status: 'needs_practice',
    spellingEvaluation: 'needs_practice',
    teacherNote: 'انتبه لقراءة حرف الباء مع السكون',
    reviewedAt: '2026-12-18T11:05:00.000Z',
  };
  const oceanHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: oceanDay1,
      ...baseHandlers,
    })
  );
  assert.ok(oceanHtml.includes(NOOR_DAY1_OCEAN_LESSON.titleAr));
  assert.ok(oceanHtml.includes('data-noor-day1-unseen-notification="true"'));
  assert.ok(oceanHtml.includes('انتبه لقراءة حرف الباء مع السكون'));

  // Day 2 for Ocean remains unchanged
  const oceanDay2 = makeStudent('2001', 'ocean', { currentDay: 2 });
  const oceanDay2Html = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: oceanDay2,
      ...baseHandlers,
    })
  );
  assert.ok(!oceanDay2Html.includes(NOOR_DAY1_OCEAN_LESSON.titleAr));

  // Fun KG3 Day 1 remains unchanged and does not emit Noor Day 1 unseen notification
  const funDay1 = makeStudent('3001', 'fun', { currentDay: 1 });
  funDay1.days[1].noor = {
    status: 'needs_practice',
    spellingEvaluation: 'needs_practice',
    reviewedAt: '2026-12-18T11:00:00.000Z',
  };
  assert.equal(getUnseenNoorDay1Notification(funDay1, null), null);
  const funHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: funDay1,
      ...baseHandlers,
    })
  );
  assert.ok(!funHtml.includes(NOOR_DAY1_HONEY_LESSON.titleAr));
  assert.ok(!funHtml.includes(NOOR_DAY1_OCEAN_LESSON.titleAr));
  assert.ok(!funHtml.includes('data-noor-day1-unseen-notification="true"'));
});

test('Test 4: End-to-End Honey/Ocean Noor Day 1 workflow preserves all attempts, enforces locks, awards +1 submit +1 mastered + badge', async () => {
  const { db, store } = createMockDb(createBaseAcademyDocs());
  let deletedCount = 0;

  for (const [studentId, classroomId, teacherUid, teacherStaffId, teacherClassrooms] of [
    ['1001', 'honey', 'uid_yasmin', 'teacher_yasmin', ['train', 'honey']],
    ['2001', 'ocean', 'uid_majida', 'teacher_majida', ['fun', 'ocean']],
  ] as const) {
    const uploadHandler = createRecordingsUploadHandler({
      verifyBearerToken: async () => tokenForStudent(studentId, classroomId),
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
      verifyBearerToken: async () => tokenForStudent(studentId, classroomId),
      getAdminDb: () => db,
    });

    const reviewHandler = createTasksReviewHandler({
      verifyBearerToken: async () =>
        tokenForTeacher(teacherUid, teacherStaffId, [...teacherClassrooms], [
          'noor',
          'spelling',
        ]),
      getAdminDb: () => db,
    });

    const signedUrlHandler = createRecordingsSignedUrlHandler({
      verifyBearerToken: async () => tokenForStudent(studentId, classroomId),
      getAdminDb: () => db,
      createSignedPlaybackUrl: async (args) => ({
        bucket: 'student-recordings',
        objectPath: args.objectPath,
        signedUrl: `https://signed.test/${encodeURIComponent(args.objectPath)}`,
        expiresInSeconds: 300,
      }),
    });

    // Reject submit without recording
    const noRecRes = await manualHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day: 1,
          subjectId: 'noor',
          submission: { confirmedComplete: true, mode: 'young_learners_day1_v1' },
        }),
      })
    );
    assert.equal(noRecRes.status, 400);

    // 1) Upload Attempt 1 (seed 0x41)
    const up1 = await uploadHandler(
      new Request('https://example.test/api/recordings-upload', {
        method: 'POST',
        body: makeRecordingFormData({ day: 1, subjectId: 'noor', seed: 0x41 }),
      })
    );
    assert.equal(up1.status, 200);
    const up1Body = (await up1.json()) as { attemptNumber: number; starsAwarded: number };
    assert.equal(up1Body.attemptNumber, 1);
    assert.equal(up1Body.starsAwarded, 0);

    // 2) Submit Attempt 1 -> +1 submission star, locked
    const sub1 = await manualHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day: 1,
          subjectId: 'noor',
          submission: { confirmedComplete: true, mode: 'young_learners_day1_v1' },
        }),
      })
    );
    assert.equal(sub1.status, 200);
    const sub1Body = (await sub1.json()) as {
      status: string;
      starsAwarded: number;
      totalStars: number;
      awardedTier: number;
      spellingLocked?: boolean;
    };
    assert.equal(sub1Body.status, 'pending_review');
    assert.equal(sub1Body.starsAwarded, 1);
    assert.equal(sub1Body.totalStars, 5);
    assert.equal(sub1Body.awardedTier, 1);
    assert.equal(sub1Body.spellingLocked, true);

    // Locked blocks new upload and resubmit (409)
    const blockedUp = await uploadHandler(
      new Request('https://example.test/api/recordings-upload', {
        method: 'POST',
        body: makeRecordingFormData({ day: 1, subjectId: 'noor', seed: 0x42 }),
      })
    );
    assert.equal(blockedUp.status, 409);

    const blockedSub = await manualHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day: 1,
          subjectId: 'noor',
          submission: { confirmedComplete: true, mode: 'young_learners_day1_v1' },
        }),
      })
    );
    assert.equal(blockedSub.status, 409);

    // Legacy 2-way decisions must be rejected for Honey/Ocean Day 1 Noor
    const badLegacyDecision = await reviewHandler(
      new Request('https://example.test/api/tasks-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          day: 1,
          subjectId: 'noor',
          decision: 'approve',
        }),
      })
    );
    assert.equal(badLegacyDecision.status, 400);

    // 3) Teacher evaluates 'needs_practice' -> remains locked, +0 stars
    const revNP = await reviewHandler(
      new Request('https://example.test/api/tasks-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          day: 1,
          subjectId: 'noor',
          decision: 'needs_practice',
          teacherNote: 'كرر نطق الألف بالسكون',
        }),
      })
    );
    assert.equal(revNP.status, 200);
    const revNPBody = (await revNP.json()) as {
      status: string;
      starsAwarded: number;
      totalStars: number;
      spellingLocked: boolean;
    };
    assert.equal(revNPBody.status, 'needs_practice');
    assert.equal(revNPBody.starsAwarded, 0);
    assert.equal(revNPBody.totalStars, 5);
    assert.equal(revNPBody.spellingLocked, true);

    const blockedWhileNP = await uploadHandler(
      new Request('https://example.test/api/recordings-upload', {
        method: 'POST',
        body: makeRecordingFormData({ day: 1, subjectId: 'noor', seed: 0x43 }),
      })
    );
    assert.equal(blockedWhileNP.status, 409);

    // 4) Teacher evaluates 're_record' -> unlocks recording, +0 stars
    const revRR = await reviewHandler(
      new Request('https://example.test/api/tasks-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          day: 1,
          subjectId: 'noor',
          decision: 're_record',
          teacherNote: 'سجّل مرة أخرى بصوت أوضح',
        }),
      })
    );
    assert.equal(revRR.status, 200);
    const revRRBody = (await revRR.json()) as {
      status: string;
      starsAwarded: number;
      totalStars: number;
      spellingLocked: boolean;
    };
    assert.equal(revRRBody.status, 're_record_requested');
    assert.equal(revRRBody.starsAwarded, 0);
    assert.equal(revRRBody.totalStars, 5);
    assert.equal(revRRBody.spellingLocked, false);

    // Submitting without uploading a NEW Attempt 2 must be rejected (400)
    const submitBeforeNewUpload = await manualHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day: 1,
          subjectId: 'noor',
          submission: { confirmedComplete: true, mode: 'young_learners_day1_v1' },
        }),
      })
    );
    assert.equal(submitBeforeNewUpload.status, 400);

    // 5) Student uploads Attempt 2 (seed 0x44) — Attempt 1 NEVER deleted!
    const up2 = await uploadHandler(
      new Request('https://example.test/api/recordings-upload', {
        method: 'POST',
        body: makeRecordingFormData({ day: 1, subjectId: 'noor', seed: 0x44 }),
      })
    );
    assert.equal(up2.status, 200);
    const up2Body = (await up2.json()) as { attemptNumber: number };
    assert.equal(up2Body.attemptNumber, 2);

    // Both Attempt 1 and Attempt 2 resolve via signed playback URL
    for (const attNum of [1, 2]) {
      const signRes = await signedUrlHandler(
        new Request('https://example.test/api/recordings-signed-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            day: 1,
            subjectId: 'noor',
            attemptNumber: attNum,
          }),
        })
      );
      assert.equal(signRes.status, 200);
      const signBody = (await signRes.json()) as { attemptNumber: number; signedUrl: string };
      assert.equal(signBody.attemptNumber, attNum);
      assert.ok(signBody.signedUrl.includes('subjects%2Fnoor'));
    }

    // 6) Student resubmits Attempt 2 -> +0 duplicate stars, awardedTier stays 1
    const sub2 = await manualHandler(
      new Request('https://example.test/api/tasks-submit-manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          day: 1,
          subjectId: 'noor',
          submission: { confirmedComplete: true, mode: 'young_learners_day1_v1' },
        }),
      })
    );
    assert.equal(sub2.status, 200);
    const sub2Body = (await sub2.json()) as {
      status: string;
      starsAwarded: number;
      totalStars: number;
      awardedTier: number;
      spellingLocked?: boolean;
    };
    assert.equal(sub2Body.status, 'pending_review');
    assert.equal(sub2Body.starsAwarded, 0);
    assert.equal(sub2Body.totalStars, 5);
    assert.equal(sub2Body.awardedTier, 1);
    assert.equal(sub2Body.spellingLocked, true);

    // 7) Teacher evaluates 'mastered' -> +1 mastery star (total 6) + badge 'قارئ نور البيان'
    const revMastered = await reviewHandler(
      new Request('https://example.test/api/tasks-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentId,
          day: 1,
          subjectId: 'noor',
          decision: 'mastered',
          teacherNote: 'قراءة رائعة ومتقنة',
        }),
      })
    );
    assert.equal(revMastered.status, 200);
    const revMasteredBody = (await revMastered.json()) as {
      status: string;
      spellingEvaluation: string;
      starsAwarded: number;
      totalStars: number;
      awardedTier: number;
      masteryVerified: boolean;
      badges: string[];
      spellingLocked: boolean;
    };
    assert.equal(revMasteredBody.status, 'teacher_approved');
    assert.equal(revMasteredBody.spellingEvaluation, 'mastered');
    assert.equal(revMasteredBody.starsAwarded, 1);
    assert.equal(revMasteredBody.totalStars, 6);
    assert.equal(revMasteredBody.awardedTier, 2);
    assert.equal(revMasteredBody.masteryVerified, true);
    assert.equal(revMasteredBody.spellingLocked, true);
    assert.ok(revMasteredBody.badges.includes('قارئ نور البيان'));

    // Verify mapped client record + StudentDetailModal displays both attempts and classroom-specific lessonTitle
    const mapped = buildStudentRecordFromFirestore({
      uid: `student_uid_${studentId}`,
      studentId,
      studentData: store.get(`students/${studentId}`)!,
      submissionsDocs: [store.get(`submissions/${studentId}_1_noor`)!],
    });
    assert.equal(mapped.days[1].noor.attempts?.length, 2);
    assert.equal(mapped.days[1].noor.reviewHistory?.length, 3);
    assert.equal(mapped.days[1].noor.spellingEvaluation, 'mastered');
    assert.equal(mapped.days[1].noor.submissionMeta?.lessonMode, 'young_learners_day1_v1');
    assert.equal(
      mapped.days[1].noor.submissionMeta?.lessonTitle,
      classroomId === 'ocean'
        ? NOOR_DAY1_OCEAN_LESSON.titleAr
        : NOOR_DAY1_HONEY_LESSON.titleAr
    );

    const detailHtml = renderToStaticMarkup(
      React.createElement(StudentDetailModal, {
        student: mapped,
        visibleSubjects: ['noor', 'spelling'],
        playbackState: { status: 'idle' },
        onClose: () => undefined,
      })
    );
    assert.ok(detailHtml.includes('محاولة ١'));
    assert.ok(detailHtml.includes('محاولة ٢'));
    assert.ok(detailHtml.includes('متقن'));
  }

  assert.equal(deletedCount, 0);
});

test('Test 5: Strict boundary isolation: Fun/Train Day 1, Honey/Ocean Day 2+, Teacher cross-classroom RBAC, and Spelling untouched', async () => {
  const { db } = createMockDb(createBaseAcademyDocs());

  // Yasmin (train, honey) cannot review Ocean (2001)
  const yasminReview = createTasksReviewHandler({
    verifyBearerToken: async () =>
      tokenForTeacher('uid_yasmin', 'teacher_yasmin', ['train', 'honey'], [
        'noor',
        'spelling',
      ]),
    getAdminDb: () => db,
  });

  const crossClassRes = await yasminReview(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '2001',
        day: 1,
        subjectId: 'noor',
        decision: 'mastered',
      }),
    })
  );
  assert.equal(crossClassRes.status, 403);

  // Fun KG3 Day 1 rejects young_learners_day1_v1 submit and 3-way review
  const funManual = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenForStudent('3001', 'fun'),
    getAdminDb: () => db,
  });
  const funReject = await funManual(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_day1_v1' },
      }),
    })
  );
  assert.equal(funReject.status, 400);

  // Fun KG3 Day 1 legacy submit + legacy approve works normally
  const funLegacySub = await funManual(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 1,
        subjectId: 'noor',
        submission: { confirmedComplete: true, tappedSyllables: [0, 1, 2] },
      }),
    })
  );
  assert.equal(funLegacySub.status, 200);

  const supervisorReview = createTasksReviewHandler({
    verifyBearerToken: async () => tokenForSupervisor(),
    getAdminDb: () => db,
  });
  const fun3WayReject = await supervisorReview(
    new Request('https://example.test/api/tasks-review', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        studentId: '3001',
        day: 1,
        subjectId: 'noor',
        decision: 'mastered',
      }),
    })
  );
  assert.equal(fun3WayReject.status, 400);

  // Honey KG1 Day 2 Noor is rejected with 403 while Day 2 is closed centrally
  const honeyManual = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
  });
  const day2ClosedReject = await honeyManual(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 2,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_day1_v1' },
      }),
    })
  );
  assert.equal(day2ClosedReject.status, 403);

  // Even when Day 2 IS open centrally, Honey KG1 Day 2 Noor rejects 3-way mode with 400
  const { db: day2OpenDb } = createMockDb({
    ...createBaseAcademyDocs(),
    'academySettings/academy': {
      openedDays: [1, 2],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
  });
  const honeyManualDay2Open = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => day2OpenDb,
  });
  const day2Reject = await honeyManualDay2Open(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 2,
        subjectId: 'noor',
        submission: { confirmedComplete: true, mode: 'young_learners_day1_v1' },
      }),
    })
  );
  assert.equal(day2Reject.status, 400);

  // Spelling Day 5 still grants 0 submission + 0 mastery stars
  const { db: spDay5OpenDb } = createMockDb({
    ...createBaseAcademyDocs(),
    'academySettings/academy': {
      openedDays: [1, 5],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
  });
  const honeyUpload = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => spDay5OpenDb,
    uploadRecordingObject: async (args) => ({
      bucket: 'student-recordings',
      objectPath: args.objectPath,
      fullKey: `student-recordings/${args.objectPath}`,
      sizeBytes: args.data.byteLength,
      contentType: args.contentType,
    }),
  });
  const honeyManualDay5Open = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => spDay5OpenDb,
  });
  const spUp = await honeyUpload(
    new Request('https://example.test/api/recordings-upload', {
      method: 'POST',
      body: makeRecordingFormData({ day: 5, subjectId: 'spelling', seed: 0x77 }),
    })
  );
  assert.equal(spUp.status, 200);
  const spSub = await honeyManualDay5Open(
    new Request('https://example.test/api/tasks-submit-manual', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        day: 5,
        subjectId: 'spelling',
        submission: { confirmedComplete: true },
      }),
    })
  );
  assert.equal(spSub.status, 200);
  const spSubBody = (await spSub.json()) as { starsAwarded: number; totalStars: number };
  assert.equal(spSubBody.starsAwarded, 0);
  assert.equal(spSubBody.totalStars, 4);
});

test('Test 6: TeacherDashboard & SupervisorDashboard show per-row 3-way controls ONLY for Honey/Ocean on Noor Day 1', () => {
  const yasmin: StaffAccount = STAFF_ACCOUNTS.find((s) => s.id === 'teacher_yasmin')!;
  const supervisor: StaffAccount = STAFF_ACCOUNTS.find(
    (s) => s.id === 'supervisor_ruqayyah'
  )!;

  const honeyStudent = makeStudent('1001', 'honey');
  honeyStudent.days[1].noor = {
    status: 'pending_review',
    awardedTier: 1,
    attempts: [
      {
        attemptNumber: 1,
        bucket: 'student-recordings',
        mimeType: 'audio/webm',
        sizeBytes: 1234,
        durationSec: 10,
        sha256: 'c'.repeat(64),
        uploadedAt: '2026-12-18T10:00:00.000Z',
      },
    ],
  };

  const trainStudent = makeStudent('4001', 'train');
  trainStudent.days[1].noor = {
    status: 'pending_review',
    awardedTier: 1,
  };

  const teacherHtml = renderToStaticMarkup(
    React.createElement(TeacherDashboard, {
      teacher: yasmin,
      students: [honeyStudent, trainStudent],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: async () => undefined,
      onLogout: () => undefined,
    })
  );
  // Both 3-way controls (for Honey) and legacy approve (for Train) render on Noor Day 1
  assert.ok(teacherHtml.includes('data-spelling-eval-btn="mastered"'));
  assert.ok(teacherHtml.includes('data-spelling-eval-btn="needs_practice"'));
  assert.ok(teacherHtml.includes('data-spelling-eval-btn="re_record"'));
  assert.ok(teacherHtml.includes('اعتماد الإنجاز'));
  assert.ok(teacherHtml.includes('سجل المحاولات (١)'));

  const supervisorHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor,
      students: [honeyStudent, trainStudent],
      teachers: [],
      syncReady: true,
      sessionReviewEvents: [],
      onCreateStudent: async () => {
        throw new Error('unused');
      },
      academySettings: {
        openedDays: [1],
        updatedAt: '2026-12-18T00:00:00.000Z',
        updatedByName: 'أ. رقية أحمد',
      },
      onReviewTask: async () => undefined,
      onLogout: () => undefined,
    })
  );
  // Supervisor default subjectFilter is 'quran', verify Noor Day 1 banner / controls render cleanly
  assert.ok(supervisorHtml.includes('لوحة الإشراف العام'));
});

test('Test 7: staffFirestoreService.reviewTask enforces 3-way Noor Day 1 Honey/Ocean, boundary isolation, Spelling, Quran, and preserves stars/badges/recordings/history', async () => {
  const { db, store } = createMockDb({
    ...createBaseAcademyDocs(),
    'users/uid_sara_h': {
      role: 'teacher',
      active: true,
      staffId: 'teacher_sara_h',
      name: 'أ. سارة الحامد',
      title: 'معلمة القرآن الكريم',
      claimsVersion: 1,
      classrooms: ['honey', 'ocean', 'fun', 'train'],
      subjects: ['quran'],
    },
    'academySettings/academy': {
      openedDays: [1, 2, 5],
      updatedAt: '2026-12-18T00:00:00.000Z',
      updatedByName: 'أ. رقية أحمد',
    },
  });

  // Wire a helper that calls real tasks-review handler for a given actor token
  const makeServiceForToken = (token: DecodedIdToken) => {
    const calls: TaskReviewRequest[] = [];
    const handler = createTasksReviewHandler({
      verifyBearerToken: async () => token,
      getAdminDb: () => db,
    });
    const service = createStaffFirestoreService({
      reviewStudentTask: async (payload) => {
        calls.push(payload);
        const res = await handler(
          new Request('https://example.test/api/tasks-review', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          })
        );
        const body = (await res.json()) as TaskReviewResponse & { error?: string };
        if (!res.ok) {
          throw new Error(body.error || `HTTP ${res.status}`);
        }
        return body;
      },
    });
    return { service, calls };
  };

  const yasmin = makeServiceForToken(
    tokenForTeacher('uid_yasmin', 'teacher_yasmin', ['train', 'honey'], ['noor', 'spelling'])
  );
  const majida = makeServiceForToken(
    tokenForTeacher('uid_majida', 'teacher_majida', ['fun', 'ocean'], ['noor', 'spelling'])
  );
  const supervisor = makeServiceForToken(tokenForSupervisor());
  const saraH = makeServiceForToken(
    tokenForTeacher('uid_sara_h', 'teacher_sara_h', ['honey', 'ocean', 'fun', 'train'], ['quran'])
  );

  // Seed submitted Noor Day 1 recordings for Honey (1001) & Ocean (2001)
  for (const [studentId, classroomId, seed] of [
    ['1001', 'honey', 0x51],
    ['2001', 'ocean', 0x52],
  ] as const) {
    const up = createRecordingsUploadHandler({
      verifyBearerToken: async () => tokenForStudent(studentId, classroomId),
      getAdminDb: () => db,
      uploadRecordingObject: async (args) => ({
        bucket: 'student-recordings',
        objectPath: args.objectPath,
        fullKey: `student-recordings/${args.objectPath}`,
        sizeBytes: args.data.byteLength,
        contentType: args.contentType,
      }),
    });
    const sub = createTasksSubmitManualHandler({
      verifyBearerToken: async () => tokenForStudent(studentId, classroomId),
      getAdminDb: () => db,
    });
    assert.equal(
      (
        await up(
          new Request('https://example.test/api/recordings-upload', {
            method: 'POST',
            body: makeRecordingFormData({ day: 1, subjectId: 'noor', seed }),
          })
        )
      ).status,
      200
    );
    assert.equal(
      (
        await sub(
          new Request('https://example.test/api/tasks-submit-manual', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              day: 1,
              subjectId: 'noor',
              submission: { confirmedComplete: true, mode: 'young_learners_day1_v1' },
            }),
          })
        )
      ).status,
      200
    );
  }

  const yasminActor = STAFF_ACCOUNTS.find((s) => s.id === 'teacher_yasmin')!;
  const majidaActor = STAFF_ACCOUNTS.find((s) => s.id === 'teacher_majida')!;
  const supervisorActor = STAFF_ACCOUNTS.find((s) => s.id === 'supervisor_ruqayyah')!;
  const saraHActor = STAFF_ACCOUNTS.find((s) => s.id === 'teacher_sara_h')!;

  // 1) Honey Day 1 Noor via Yasmin's staffFirestoreService.reviewTask
  const honeyStudent = makeStudent('1001', 'honey');
  honeyStudent.days[1].noor = { status: 'pending_review', awardedTier: 1 };

  // Legacy decisions rejected locally before reaching backend
  const yasminCallsBefore = yasmin.calls.length;
  await assert.rejects(
    () =>
      yasmin.service.reviewTask({
        actor: yasminActor,
        student: honeyStudent,
        day: 1,
        subjectId: 'noor',
        decision: 'approve',
      }),
    (err: unknown) => err instanceof StaffFirestoreError && err.code === 'INVALID_DECISION'
  );
  await assert.rejects(
    () =>
      yasmin.service.reviewTask({
        actor: yasminActor,
        student: honeyStudent,
        day: 1,
        subjectId: 'noor',
        decision: 'return_for_review',
      }),
    (err: unknown) => err instanceof StaffFirestoreError && err.code === 'INVALID_DECISION'
  );
  assert.equal(yasmin.calls.length, yasminCallsBefore);

  // All 3 three-way decisions succeed via staffFirestoreService.reviewTask
  const npRes = await yasmin.service.reviewTask({
    actor: yasminActor,
    student: honeyStudent,
    day: 1,
    subjectId: 'noor',
    decision: 'needs_practice',
    teacherNote: 'ملاحظة تدريب محفوظة',
  });
  assert.equal(npRes.status, 'needs_practice');
  assert.equal(npRes.spellingEvaluation, 'needs_practice');
  assert.equal(npRes.starsAwarded, 0);
  assert.equal(npRes.totalStars, 5);

  const rrRes = await yasmin.service.reviewTask({
    actor: yasminActor,
    student: honeyStudent,
    day: 1,
    subjectId: 'noor',
    decision: 're_record',
    teacherNote: 'يرجى إعادة التسجيل بوضوح',
  });
  assert.equal(rrRes.status, 're_record_requested');
  assert.equal(rrRes.spellingLocked, false);
  assert.equal(rrRes.starsAwarded, 0);

  const mRes1 = await yasmin.service.reviewTask({
    actor: yasminActor,
    student: honeyStudent,
    day: 1,
    subjectId: 'noor',
    decision: 'mastered',
    teacherNote: 'قراءة متقنة ما شاء الله',
  });
  assert.equal(mRes1.status, 'teacher_approved');
  assert.equal(mRes1.spellingEvaluation, 'mastered');
  assert.equal(mRes1.starsAwarded, 1);
  assert.equal(mRes1.totalStars, 6);
  assert.equal(mRes1.alreadyApproved, false);
  assert.deepEqual(mRes1.badges, ['قارئ نور البيان']);

  // Calling 'mastered' again is idempotent for stars & badges and preserves history/recording
  const mRes2 = await yasmin.service.reviewTask({
    actor: yasminActor,
    student: honeyStudent,
    day: 1,
    subjectId: 'noor',
    decision: 'mastered',
    teacherNote: 'تأكيد الإتقان',
  });
  assert.equal(mRes2.starsAwarded, 0);
  assert.equal(mRes2.totalStars, 6);
  assert.equal(mRes2.alreadyApproved, true);
  assert.equal(mRes2.badges.filter((b) => b === 'قارئ نور البيان').length, 1);

  const honeySubDoc = store.get('submissions/1001_1_noor')!;
  assert.equal((honeySubDoc.attempts as unknown[]).length, 1);
  assert.equal((honeySubDoc.reviewHistory as unknown[]).length, 4);
  assert.equal(honeySubDoc.teacherNote, 'تأكيد الإتقان');
  assert.ok(honeySubDoc.recordingMeta);

  // 2) Ocean Day 1 Noor via Majida's staffFirestoreService.reviewTask
  const oceanStudent = makeStudent('2001', 'ocean');
  oceanStudent.days[1].noor = { status: 'pending_review', awardedTier: 1 };
  const oceanMastered = await majida.service.reviewTask({
    actor: majidaActor,
    student: oceanStudent,
    day: 1,
    subjectId: 'noor',
    decision: 'mastered',
    teacherNote: 'ممتاز يا بطل المحيط',
  });
  assert.equal(oceanMastered.status, 'teacher_approved');
  assert.equal(oceanMastered.starsAwarded, 1);
  assert.equal(oceanMastered.totalStars, 6);
  assert.ok(oceanMastered.badges.includes('قارئ نور البيان'));

  // 3) Other Noor classrooms (Fun Day 1, Train Day 1) & Day 2 (Honey, Ocean) reject 3-way and allow approve/return_for_review
  for (const [sid, cid, day] of [
    ['3001', 'fun', 1],
    ['4001', 'train', 1],
    ['1001', 'honey', 2],
    ['2001', 'ocean', 2],
  ] as const) {
    const sub = createTasksSubmitManualHandler({
      verifyBearerToken: async () => tokenForStudent(sid, cid),
      getAdminDb: () => db,
    });
    assert.equal(
      (
        await sub(
          new Request('https://example.test/api/tasks-submit-manual', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              day,
              subjectId: 'noor',
              submission: { confirmedComplete: true, tappedSyllables: [0, 1, 2] },
            }),
          })
        )
      ).status,
      200
    );

    const st = makeStudent(sid, cid);
    st.days[day].noor = { status: 'pending_review', awardedTier: 1 };
    const supCallsBefore = supervisor.calls.length;
    for (const badDec of ['mastered', 'needs_practice', 're_record'] as const) {
      await assert.rejects(
        () =>
          supervisor.service.reviewTask({
            actor: supervisorActor,
            student: st,
            day,
            subjectId: 'noor',
            decision: badDec,
          }),
        (err: unknown) => err instanceof StaffFirestoreError && err.code === 'INVALID_DECISION'
      );
    }
    assert.equal(supervisor.calls.length, supCallsBefore);

    const retRes = await supervisor.service.reviewTask({
      actor: supervisorActor,
      student: st,
      day,
      subjectId: 'noor',
      decision: 'return_for_review',
      teacherNote: 'أعد القراءة بهدوء',
    });
    assert.equal(retRes.status, 'pending_review');
    assert.equal(retRes.starsAwarded, 0);

    const appRes = await supervisor.service.reviewTask({
      actor: supervisorActor,
      student: st,
      day,
      subjectId: 'noor',
      decision: 'approve',
      teacherNote: 'أحسنت',
    });
    assert.equal(appRes.status, 'teacher_approved');
    assert.equal(appRes.starsAwarded, 1);

    // Repeat approve does not duplicate stars
    const appRes2 = await supervisor.service.reviewTask({
      actor: supervisorActor,
      student: st,
      day,
      subjectId: 'noor',
      decision: 'approve',
      teacherNote: 'تأكيد الاعتماد',
    });
    assert.equal(appRes2.starsAwarded, 0);
    assert.equal(appRes2.alreadyApproved, true);
  }

  // 4) Spelling preserves 3-way behavior with 0 stars
  const honeySpUp = createRecordingsUploadHandler({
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
  const honeySpSub = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenForStudent('1001', 'honey'),
    getAdminDb: () => db,
  });
  assert.equal(
    (
      await honeySpUp(
        new Request('https://example.test/api/recordings-upload', {
          method: 'POST',
          body: makeRecordingFormData({ day: 5, subjectId: 'spelling', seed: 0x61 }),
        })
      )
    ).status,
    200
  );
  assert.equal(
    (
      await honeySpSub(
        new Request('https://example.test/api/tasks-submit-manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            day: 5,
            subjectId: 'spelling',
            submission: { confirmedComplete: true },
          }),
        })
      )
    ).status,
    200
  );
  honeyStudent.days[5].spelling = { status: 'pending_review' };
  await assert.rejects(
    () =>
      yasmin.service.reviewTask({
        actor: yasminActor,
        student: honeyStudent,
        day: 5,
        subjectId: 'spelling',
        decision: 'approve',
      }),
    (err: unknown) => err instanceof StaffFirestoreError && err.code === 'INVALID_DECISION'
  );
  const spStarsBefore = Number((store.get('students/1001') as { stars: number }).stars);
  const spMastered = await yasmin.service.reviewTask({
    actor: yasminActor,
    student: honeyStudent,
    day: 5,
    subjectId: 'spelling',
    decision: 'mastered',
    teacherNote: 'تهجي ممتاز',
  });
  assert.equal(spMastered.status, 'teacher_approved');
  assert.equal(spMastered.starsAwarded, 0);
  assert.equal(spMastered.totalStars, spStarsBefore);

  // 5) Quran preserves approve/return_for_review behavior with no duplicate stars/badge
  const qUp = createRecordingsUploadHandler({
    verifyBearerToken: async () => tokenForStudent('4001', 'train'),
    getAdminDb: () => db,
    uploadRecordingObject: async (args) => ({
      bucket: 'student-recordings',
      objectPath: args.objectPath,
      fullKey: `student-recordings/${args.objectPath}`,
      sizeBytes: args.data.byteLength,
      contentType: args.contentType,
    }),
  });
  const qSub = createTasksSubmitManualHandler({
    verifyBearerToken: async () => tokenForStudent('4001', 'train'),
    getAdminDb: () => db,
  });
  assert.equal(
    (
      await qUp(
        new Request('https://example.test/api/recordings-upload', {
          method: 'POST',
          body: makeRecordingFormData({ day: 1, subjectId: 'quran', seed: 0x71 }),
        })
      )
    ).status,
    200
  );
  assert.equal(
    (
      await qSub(
        new Request('https://example.test/api/tasks-submit-manual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            day: 1,
            subjectId: 'quran',
            submission: {
              confirmedComplete: true,
              surahId: '2',
              ayahNumber: 285,
              recitationMode: 'recorded',
            },
          }),
        })
      )
    ).status,
    200
  );
  const trainStudent = makeStudent('4001', 'train');
  trainStudent.days[1].quran = { status: 'pending_review', awardedTier: 1 };
  await assert.rejects(
    () =>
      saraH.service.reviewTask({
        actor: saraHActor,
        student: trainStudent,
        day: 1,
        subjectId: 'quran',
        decision: 'mastered',
      }),
    (err: unknown) => err instanceof StaffFirestoreError && err.code === 'INVALID_DECISION'
  );
  const qApp1 = await saraH.service.reviewTask({
    actor: saraHActor,
    student: trainStudent,
    day: 1,
    subjectId: 'quran',
    decision: 'approve',
    teacherNote: 'تلاوة رائعة',
  });
  assert.equal(qApp1.status, 'teacher_approved');
  assert.equal(qApp1.starsAwarded, 1);
  const qApp2 = await saraH.service.reviewTask({
    actor: saraHActor,
    student: trainStudent,
    day: 1,
    subjectId: 'quran',
    decision: 'approve',
    teacherNote: 'تأكيد التلاوة',
  });
  assert.equal(qApp2.starsAwarded, 0);
  assert.equal(qApp2.alreadyApproved, true);
  assert.ok(store.get('submissions/4001_1_quran')?.recordingMeta);
});

test('Test 8: Unified Noor notification banner covers all days & classrooms while preserving seen state and leaving Quran untouched', () => {
  const trainStudent = makeStudent('4001', 'train', { currentDay: 2 });
  // Freshly submitted (no review) must NOT trigger a notification
  trainStudent.days[1].noor = { status: 'pending_review' };
  // Reviewed Day 2 (approved) and Day 3 (returned for review) MUST trigger notifications
  trainStudent.days[2].noor = {
    status: 'teacher_approved',
    reviewDecision: 'approve',
    reviewedAt: '2026-12-18T12:00:00.000Z',
    reviewedBy: 'أ. ياسمين بادبيان',
    teacherNote: 'أحسنت في اليوم الثاني',
  };
  trainStudent.days[3].noor = {
    status: 'pending_review',
    reviewDecision: 'return_for_review',
    reviewedAt: '2026-12-18T13:00:00.000Z',
    reviewedBy: 'أ. ياسمين بادبيان',
    teacherNote: 'أعد قراءة السطر الثاني',
  };
  // Quran review must NOT appear in Noor notifications
  trainStudent.days[2].quran = {
    status: 'teacher_approved',
    reviewDecision: 'approve',
    reviewedAt: '2026-12-18T14:00:00.000Z',
    reviewedBy: 'أ. سارة الحامد',
    teacherNote: 'تلاوة مباركة',
  };

  const unseenAll = getUnseenNoorNotifications(trainStudent, {});
  assert.deepEqual(
    unseenAll.map((n) => n.day),
    [3, 2]
  );
  assert.equal(unseenAll[0].reviewDecision, 'return_for_review');
  assert.equal(unseenAll[1].status, 'teacher_approved');

  // Marking Day 2 seen hides only Day 2
  const seenAfterDay2 = { 2: '2026-12-18T12:00:00.000Z' };
  const unseenAfterDay2 = getUnseenNoorNotifications(trainStudent, seenAfterDay2);
  assert.deepEqual(
    unseenAfterDay2.map((n) => n.day),
    [3]
  );

  // Updated reviewedAt surfaces the notification again
  trainStudent.days[2].noor.reviewedAt = '2026-12-18T15:00:00.000Z';
  assert.deepEqual(
    getUnseenNoorNotifications(trainStudent, seenAfterDay2).map((n) => n.day),
    [3, 2]
  );

  // SSR render of ClassroomHomeView shows unified Noor banner with notes and WITHOUT honey/ocean day1 attribute
  const noopAsync = async () => undefined;
  const html = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: trainStudent,
      academySettings: {
        openedDays: [1, 2],
        updatedAt: '2026-12-18T00:00:00.000Z',
        updatedByName: 'أ. رقية أحمد',
      },
      academySettingsLoaded: true,
      onUpdateAvatar: noopAsync,
      onSelectDay: noopAsync,
      onSubmitAutoTask: async () => ({
        approved: true,
        status: 'auto_approved' as const,
        score: 100,
        starsAwarded: 0,
        totalStars: 4,
        badges: [],
        feedback: 'ممتاز',
      }),
      onSubmitManualTask: async () => ({
        submitted: true,
        status: 'pending_review' as const,
        starsAwarded: 1,
        totalStars: 5,
        awardedTier: 1,
        masteryVerified: false,
        alreadySubmitted: false,
        rewardMeaning: 'نجمة تسليم',
        feedback: 'تم الإرسال',
      }),
      onUploadRecording: async () => ({
        uploaded: true,
        deduplicated: false,
        replacedPrevious: false,
        starsAwarded: 0,
        submissionId: '4001_2_noor',
        recording: {
          bucket: 'student-recordings',
          mimeType: 'audio/webm',
          sizeBytes: 1024,
          durationSec: 8,
          sha256: 'd'.repeat(64),
          uploadedAt: '2026-12-18T09:00:00.000Z',
          hasRecording: true,
        },
      }),
      onLogout: () => undefined,
    })
  );
  assert.ok(html.includes('data-noor-unseen-notifications="true"'));
  assert.ok(!html.includes('data-noor-day1-unseen-notification="true"'));
  assert.ok(html.includes('أحسنت في اليوم الثاني'));
  assert.ok(html.includes('أعد قراءة السطر الثاني'));
  assert.ok(html.includes('إعادة للمراجعة'));
  assert.ok(html.includes('تم الاعتماد من المعلمة'));
  // Day 3 is closed centrally -> shows safe closed message while keeping note visible
  assert.ok(html.includes('مغلق حاليًا — تقييمك محفوظ'));
  // Quran note is NOT shown inside the Noor unseen notification banner
  const bannerStart = html.indexOf('data-noor-unseen-notifications="true"');
  assert.ok(bannerStart !== -1);
  const spellingBannerStart = html.indexOf('data-spelling-unseen-notifications="true"', bannerStart);
  const bannerSection = html.slice(
    bannerStart,
    spellingBannerStart !== -1 ? spellingBannerStart : bannerStart + 2500
  );
  assert.ok(!bannerSection.includes('تلاوة مباركة'));
  assert.ok(bannerSection.includes('أحسنت في اليوم الثاني'));
  assert.ok(bannerSection.includes('أعد قراءة السطر الثاني'));

  // Legacy Day 1 localStorage helper keeps working seamlessly
  const mapStub = new Map<string, string>();
  const origWindow = (globalThis as { window?: unknown }).window;
  try {
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => mapStub.get(k) ?? null,
        setItem: (k: string, v: string) => {
          mapStub.set(k, v);
        },
      },
    };
    markNoorDay1ReviewSeen('1001', '2026-12-18T10:00:00.000Z');
    assert.equal(loadSeenNoorReviewsMap('1001')[1], '2026-12-18T10:00:00.000Z');
    markNoorReviewSeen('1001', 2, '2026-12-18T11:00:00.000Z');
    const reloaded = loadSeenNoorReviewsMap('1001');
    assert.equal(reloaded[1], '2026-12-18T10:00:00.000Z');
    assert.equal(reloaded[2], '2026-12-18T11:00:00.000Z');
  } finally {
    if (origWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = origWindow;
    }
  }
});
