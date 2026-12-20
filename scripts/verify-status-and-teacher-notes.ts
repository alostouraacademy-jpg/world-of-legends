import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTasksReviewHandler } from '../netlify/functions/tasks-review.ts';
import { STAFF_ACCOUNTS, getStatusLabel } from '../src/data/academyData.ts';
import {
  buildStudentRecordFromFirestore,
  mapSubmissionDocToTaskProgress,
} from '../src/services/studentFirestoreService.ts';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { DailyTasksModal } from '../src/components/DailyTasksModal.tsx';
import { HoneyEnglishLessonView } from '../src/components/HoneyEnglishLessonView.tsx';
import { OceanEnglishLessonView } from '../src/components/OceanEnglishLessonView.tsx';
import { SupervisorDashboard } from '../src/components/SupervisorDashboard.tsx';
import { TeacherDashboard } from '../src/components/TeacherDashboard.tsx';
import type {
  ClassroomId,
  DailyTasksMap,
  StudentRecord,
  SubjectId,
} from '../src/types/academy.ts';

type StoreDoc = Record<string, unknown>;

function createFakeAdminDb(initialDocs: Record<string, StoreDoc>) {
  const docs = new Map<string, StoreDoc>();
  for (const [k, v] of Object.entries(initialDocs)) {
    docs.set(k, structuredClone(v));
  }
  let autoIdCounter = 0;

  const makeRef = (collectionName: string, docId: string) => {
    const key = `${collectionName}/${docId}`;
    return {
      key,
      id: docId,
      async get() {
        const data = docs.get(key);
        return {
          exists: Boolean(data),
          data: () => (data ? structuredClone(data) : undefined),
        };
      },
    };
  };

  const db = {
    collection(collectionName: string) {
      return {
        doc(docId?: string) {
          const resolvedId = docId ?? `auto_${++autoIdCounter}`;
          return makeRef(collectionName, resolvedId);
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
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
      }) => Promise<T>
    ): Promise<T> {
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
              v &&
              typeof v === 'object' &&
              v.constructor?.name === 'ServerTimestampTransform'
                ? '2026-12-20T14:30:00.000Z'
                : structuredClone(v);
          }
          docs.set(ref.key, { ...prev, ...normalized });
        },
        update: (ref: ReturnType<typeof makeRef>, patch: StoreDoc) => {
          const prev = docs.get(ref.key);
          if (!prev) throw new Error(`Missing doc ${ref.key}`);
          const normalized: StoreDoc = {};
          for (const [k, v] of Object.entries(patch)) {
            normalized[k] =
              v &&
              typeof v === 'object' &&
              v.constructor?.name === 'ServerTimestampTransform'
                ? '2026-12-20T14:30:00.000Z'
                : structuredClone(v);
          }
          docs.set(ref.key, { ...prev, ...normalized });
        },
      };
      return fn(tx);
    },
  };

  return { db, docs };
}

function buildReviewReq(body: Record<string, unknown>) {
  return new Request('https://example.test/api/tasks-review', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function makeStaffToken(opts: {
  uid: string;
  role: 'teacher' | 'supervisor';
  staffId: string;
  classrooms?: ClassroomId[];
  subjects?: SubjectId[];
}) {
  return {
    uid: opts.uid,
    role: opts.role,
    staffId: opts.staffId,
    claimsVersion: 1,
    ...(opts.role === 'teacher'
      ? { classrooms: opts.classrooms ?? [], subjects: opts.subjects ?? [] }
      : {}),
  };
}

function makeEmptyStudent(
  classroomId: ClassroomId,
  studentId: string,
  currentDay = 1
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
    id: studentId,
    name: `طالبة ${classroomId}`,
    classroomId,
    stars: 5,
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

const openSettings = {
  openedDays: [1, 2, 3],
  updatedAt: '2026-12-20T00:00:00.000Z',
  updatedByName: 'الإدارة',
};

test('1. save_note works for Teacher Bushra on Honey & Ocean English, preserves auto_approved status/stars, and avoids duplicate auditLogs on edits', async () => {
  const { db, docs } = createFakeAdminDb({
    'users/staff_bushra': {
      active: true,
      role: 'teacher',
      staffId: 'teacher_bushra',
      claimsVersion: 1,
      name: 'أ. بشرى الخلاقي',
      classrooms: ['honey', 'ocean'],
      subjects: ['english'],
    },
    'users/staff_sara_k': {
      active: true,
      role: 'teacher',
      staffId: 'teacher_sara_k',
      claimsVersion: 1,
      name: 'أ. سارة الخلاقي',
      classrooms: ['train', 'fun'],
      subjects: ['english'],
    },
    'users/staff_sup': {
      active: true,
      role: 'supervisor',
      staffId: 'supervisor_ruqayyah',
      claimsVersion: 1,
      name: 'أ. رقية أحمد',
    },
    'students/1001': {
      id: '1001',
      authUid: 'uid_1001',
      name: 'عائشة العسل',
      classroomId: 'honey',
      stars: 2,
      badges: [],
      currentDay: 1,
    },
    'students/2001': {
      id: '2001',
      authUid: 'uid_2001',
      name: 'مريم المحيط',
      classroomId: 'ocean',
      stars: 2,
      badges: [],
      currentDay: 1,
    },
    'students/4001': {
      id: '4001',
      authUid: 'uid_4001',
      name: 'نورة القطار',
      classroomId: 'train',
      stars: 1,
      badges: [],
      currentDay: 1,
    },
    'submissions/1001_1_english': {
      studentId: '1001',
      authUid: 'uid_1001',
      day: 1,
      subjectId: 'english',
      classroomId: 'honey',
      status: 'auto_approved',
      score: 100,
      awardedTier: 2,
      starsAwarded: 2,
      masteryVerified: true,
      updatedAt: '2026-12-20T10:00:00.000Z',
    },
    'submissions/2001_1_english': {
      studentId: '2001',
      day: 1,
      subjectId: 'english',
      classroomId: 'ocean',
      status: 'auto_approved',
      score: 100,
      awardedTier: 2,
      starsAwarded: 2,
      masteryVerified: true,
      updatedAt: '2026-12-20T10:05:00.000Z',
    },
    'submissions/1001_1_math': {
      studentId: '1001',
      day: 1,
      subjectId: 'math',
      classroomId: 'honey',
      status: 'auto_approved',
      score: 100,
      awardedTier: 2,
    },
    'submissions/4001_1_english': {
      studentId: '4001',
      day: 1,
      subjectId: 'english',
      classroomId: 'train',
      status: 'pending_review',
      awardedTier: 1,
    },
  });

  const bushraHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      makeStaffToken({
        uid: 'staff_bushra',
        role: 'teacher',
        staffId: 'teacher_bushra',
        classrooms: ['honey', 'ocean'],
        subjects: ['english'],
      }) as never,
    getAdminDb: () => db as never,
  });

  // First save_note on Honey English Day 1
  const res1 = await bushraHandler(
    buildReviewReq({
      studentId: '1001',
      day: 1,
      subjectId: 'english',
      decision: 'save_note',
      teacherNote: 'أحسنتِ يا بطلة',
    })
  );
  assert.equal(res1.status, 200);
  const json1 = (await res1.json()) as Record<string, unknown>;
  assert.equal(json1.reviewed, true);
  assert.equal(json1.decision, 'save_note');
  assert.equal(json1.status, 'auto_approved');
  assert.equal(json1.starsAwarded, 0);
  assert.equal(json1.totalStars, 2);
  assert.equal(json1.awardedTier, 2);
  assert.equal(json1.teacherNote, 'أحسنتِ يا بطلة');
  assert.equal(json1.noteUpdatedBy, 'أ. بشرى الخلاقي');
  assert.equal(json1.noteAttemptNumber, 1);

  // Edit note second time -> updates same deterministic auditLogs/note_1001_1_english without duplicates
  const res2 = await bushraHandler(
    buildReviewReq({
      studentId: '1001',
      day: 1,
      subjectId: 'english',
      decision: 'save_note',
      teacherNote: 'عمل رائع ومستمر!',
    })
  );
  assert.equal(res2.status, 200);
  const json2 = (await res2.json()) as Record<string, unknown>;
  assert.equal(json2.teacherNote, 'عمل رائع ومستمر!');
  assert.equal(json2.starsAwarded, 0);
  assert.equal(json2.status, 'auto_approved');

  const auditKeys = [...docs.keys()].filter((k) => k.startsWith('auditLogs/'));
  assert.deepEqual(auditKeys, ['auditLogs/note_1001_1_english']);

  // Ocean English Day 1 also succeeds
  const oceanRes = await bushraHandler(
    buildReviewReq({
      studentId: '2001',
      day: 1,
      subjectId: 'english',
      decision: 'save_note',
      teacherNote: 'ممتازة في التمييز بين الحروف',
    })
  );
  assert.equal(oceanRes.status, 200);
  const oceanJson = (await oceanRes.json()) as Record<string, unknown>;
  assert.equal(oceanJson.status, 'auto_approved');
  assert.equal(oceanJson.noteUpdatedBy, 'أ. بشرى الخلاقي');

  // Hydration preserves noteUpdatedBy, noteUpdatedAt, noteAttemptNumber
  const parsed = mapSubmissionDocToTaskProgress(
    docs.get('submissions/1001_1_english')!
  );
  assert.ok(parsed);
  assert.equal(parsed.progress.status, 'auto_approved');
  assert.equal(parsed.progress.teacherNote, 'عمل رائع ومستمر!');
  assert.equal(parsed.progress.noteUpdatedBy, 'أ. بشرى الخلاقي');
  assert.equal(parsed.progress.noteAttemptNumber, 1);
  assert.ok(parsed.progress.noteUpdatedAt);

  // Student buildStudentRecordFromFirestore maps it cleanly
  const hydrated = buildStudentRecordFromFirestore({
    uid: 'uid_1001',
    studentId: '1001',
    studentData: docs.get('students/1001')!,
    submissionsDocs: [docs.get('submissions/1001_1_english')!],
  });
  assert.equal(hydrated.days[1].english.teacherNote, 'عمل رائع ومستمر!');
  assert.equal(hydrated.days[1].english.noteUpdatedBy, 'أ. بشرى الخلاقي');
});

test('2. RBAC & input validation: strict isolation, unsubmitted 409, note length <= 300, forbidden client fields, no approve on Honey English', async () => {
  const { db } = createFakeAdminDb({
    'users/staff_bushra': {
      active: true,
      role: 'teacher',
      staffId: 'teacher_bushra',
      claimsVersion: 1,
      name: 'أ. بشرى الخلاقي',
      classrooms: ['honey', 'ocean'],
      subjects: ['english'],
    },
    'users/staff_sara_k': {
      active: true,
      role: 'teacher',
      staffId: 'teacher_sara_k',
      claimsVersion: 1,
      name: 'أ. سارة الخلاقي',
      classrooms: ['train', 'fun'],
      subjects: ['english'],
    },
    'users/staff_sup': {
      active: true,
      role: 'supervisor',
      staffId: 'supervisor_ruqayyah',
      claimsVersion: 1,
      name: 'أ. رقية أحمد',
    },
    'students/1001': {
      id: '1001',
      authUid: 'uid_1001',
      name: 'عائشة',
      classroomId: 'honey',
      stars: 2,
      badges: [],
      currentDay: 1,
    },
    'students/4001': {
      id: '4001',
      authUid: 'uid_4001',
      name: 'نورة',
      classroomId: 'train',
      stars: 1,
      badges: [],
      currentDay: 1,
    },
    'submissions/1001_1_english': {
      studentId: '1001',
      day: 1,
      subjectId: 'english',
      classroomId: 'honey',
      status: 'auto_approved',
      score: 100,
      awardedTier: 2,
    },
    'submissions/1001_1_math': {
      studentId: '1001',
      day: 1,
      subjectId: 'math',
      classroomId: 'honey',
      status: 'auto_approved',
      score: 100,
      awardedTier: 2,
    },
    'submissions/4001_1_english': {
      studentId: '4001',
      day: 1,
      subjectId: 'english',
      classroomId: 'train',
      status: 'pending_review',
      awardedTier: 1,
    },
  });

  const bushraHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      makeStaffToken({
        uid: 'staff_bushra',
        role: 'teacher',
        staffId: 'teacher_bushra',
        classrooms: ['honey', 'ocean'],
        subjects: ['english'],
      }) as never,
    getAdminDb: () => db as never,
  });

  const saraKHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      makeStaffToken({
        uid: 'staff_sara_k',
        role: 'teacher',
        staffId: 'teacher_sara_k',
        classrooms: ['train', 'fun'],
        subjects: ['english'],
      }) as never,
    getAdminDb: () => db as never,
  });

  const supHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      makeStaffToken({
        uid: 'staff_sup',
        role: 'supervisor',
        staffId: 'supervisor_ruqayyah',
      }) as never,
    getAdminDb: () => db as never,
  });

  // Bushra blocked from Train English (403) & Honey Math (403)
  assert.equal(
    (
      await bushraHandler(
        buildReviewReq({
          studentId: '4001',
          day: 1,
          subjectId: 'english',
          decision: 'save_note',
          teacherNote: 'ملاحظة',
        })
      )
    ).status,
    403
  );
  assert.equal(
    (
      await bushraHandler(
        buildReviewReq({
          studentId: '1001',
          day: 1,
          subjectId: 'math',
          decision: 'save_note',
          teacherNote: 'ملاحظة',
        })
      )
    ).status,
    403
  );

  // Sara K blocked from Honey English (403)
  assert.equal(
    (
      await saraKHandler(
        buildReviewReq({
          studentId: '1001',
          day: 1,
          subjectId: 'english',
          decision: 'save_note',
          teacherNote: 'ملاحظة',
        })
      )
    ).status,
    403
  );

  // Approve & return_for_review on Honey English still rejected (400) for both Bushra and Supervisor
  assert.equal(
    (
      await bushraHandler(
        buildReviewReq({
          studentId: '1001',
          day: 1,
          subjectId: 'english',
          decision: 'approve',
        })
      )
    ).status,
    400
  );
  assert.equal(
    (
      await supHandler(
        buildReviewReq({
          studentId: '1001',
          day: 1,
          subjectId: 'english',
          decision: 'approve',
        })
      )
    ).status,
    400
  );

  // Supervisor save_note on Math is rejected (400)
  assert.equal(
    (
      await supHandler(
        buildReviewReq({
          studentId: '1001',
          day: 1,
          subjectId: 'math',
          decision: 'save_note',
          teacherNote: 'ملاحظة',
        })
      )
    ).status,
    400
  );

  // Unsubmitted Day 2 Honey English returns 409
  assert.equal(
    (
      await bushraHandler(
        buildReviewReq({
          studentId: '1001',
          day: 2,
          subjectId: 'english',
          decision: 'save_note',
          teacherNote: 'أحسنتِ',
        })
      )
    ).status,
    409
  );

  // Empty note & > 300 chars rejected (400)
  assert.equal(
    (
      await bushraHandler(
        buildReviewReq({
          studentId: '1001',
          day: 1,
          subjectId: 'english',
          decision: 'save_note',
          teacherNote: '   ',
        })
      )
    ).status,
    400
  );
  assert.equal(
    (
      await bushraHandler(
        buildReviewReq({
          studentId: '1001',
          day: 1,
          subjectId: 'english',
          decision: 'save_note',
          teacherNote: 'أ'.repeat(301),
        })
      )
    ).status,
    400
  );

  // Forbidden client fields rejected (400)
  for (const field of ['noteUpdatedAt', 'noteUpdatedBy', 'noteAttemptNumber', 'status', 'stars']) {
    const res = await bushraHandler(
      buildReviewReq({
        studentId: '1001',
        day: 1,
        subjectId: 'english',
        decision: 'save_note',
        teacherNote: 'أحسنتِ',
        [field]: field === 'stars' ? 99 : 'spoof',
      })
    );
    assert.equal(res.status, 400, `Forbidden field ${field} must return 400`);
  }

  // Manual approve with empty note still succeeds cleanly (note optional)
  const approveEmptyNote = await saraKHandler(
    buildReviewReq({
      studentId: '4001',
      day: 1,
      subjectId: 'english',
      decision: 'approve',
    })
  );
  assert.equal(approveEmptyNote.status, 200);
});

test('3. Multi-attempt save_note links cleanly to specified attemptNumber without altering evaluation, status, or reviewHistory; firestore.rules blocks client writes', async () => {
  const { db, docs } = createFakeAdminDb({
    'users/staff_yasmin': {
      active: true,
      role: 'teacher',
      staffId: 'teacher_yasmin',
      claimsVersion: 1,
      name: 'أ. ياسمين بادبيان',
      classrooms: ['train', 'honey'],
      subjects: ['noor', 'spelling'],
    },
    'students/1001': {
      id: '1001',
      authUid: 'uid_1001',
      name: 'عائشة',
      classroomId: 'honey',
      stars: 2,
      badges: ['قارئ التهجي المتميز'],
      currentDay: 5,
    },
    'submissions/1001_5_spelling': {
      studentId: '1001',
      day: 5,
      subjectId: 'spelling',
      classroomId: 'honey',
      status: 'teacher_approved',
      spellingEvaluation: 'mastered',
      spellingLocked: true,
      masteryVerified: true,
      awardedTier: 2,
      lastAttemptNumber: 2,
      attempts: [
        { attemptNumber: 1, durationSec: 12, spellingEvaluation: 'needs_practice' },
        { attemptNumber: 2, durationSec: 15, spellingEvaluation: 'mastered' },
      ],
      reviewHistory: [
        {
          attemptNumber: 1,
          decision: 'needs_practice',
          statusAfter: 'needs_practice',
          reviewedBy: 'أ. ياسمين بادبيان',
          reviewedAt: '2026-12-20T09:00:00.000Z',
        },
        {
          attemptNumber: 2,
          decision: 'mastered',
          statusAfter: 'teacher_approved',
          reviewedBy: 'أ. ياسمين بادبيان',
          reviewedAt: '2026-12-20T10:00:00.000Z',
        },
      ],
    },
  });

  const yasminHandler = createTasksReviewHandler({
    verifyBearerToken: async () =>
      makeStaffToken({
        uid: 'staff_yasmin',
        role: 'teacher',
        staffId: 'teacher_yasmin',
        classrooms: ['train', 'honey'],
        subjects: ['noor', 'spelling'],
      }) as never,
    getAdminDb: () => db as never,
  });

  // Non-existent attemptNumber -> 400
  const badAttempt = await yasminHandler(
    buildReviewReq({
      studentId: '1001',
      day: 5,
      subjectId: 'spelling',
      decision: 'save_note',
      attemptNumber: 7,
      teacherNote: 'ملاحظة',
    })
  );
  assert.equal(badAttempt.status, 400);

  // Valid attemptNumber 1 -> updates attempt 1 only, preserves mastered & reviewHistory length 2
  const okRes = await yasminHandler(
    buildReviewReq({
      studentId: '1001',
      day: 5,
      subjectId: 'spelling',
      decision: 'save_note',
      attemptNumber: 1,
      teacherNote: 'حاولي مرة أخرى، أنتِ قادرة',
    })
  );
  assert.equal(okRes.status, 200);
  const okJson = (await okRes.json()) as Record<string, unknown>;
  assert.equal(okJson.status, 'teacher_approved');
  assert.equal(okJson.spellingEvaluation, 'mastered');
  assert.equal(okJson.noteAttemptNumber, 1);
  assert.equal(okJson.starsAwarded, 0);

  const subDoc = docs.get('submissions/1001_5_spelling')!;
  const attempts = subDoc.attempts as Record<string, unknown>[];
  assert.equal(attempts[0].teacherNote, 'حاولي مرة أخرى، أنتِ قادرة');
  assert.equal(attempts[0].noteUpdatedBy, 'أ. ياسمين بادبيان');
  assert.equal(attempts[1].teacherNote, undefined);
  assert.equal((subDoc.reviewHistory as unknown[]).length, 2);

  // Verify Firestore rules block direct client writes to submissions
  const rulesText = fs.readFileSync(
    path.resolve(process.cwd(), 'firestore.rules'),
    'utf8'
  );
  assert.match(
    rulesText,
    /match \/submissions\/\{submissionId\}[\s\S]*allow create, update, delete:\s*if false;/
  );
});

test('4. Standardized status labels + Teacher/Supervisor UI note editor + Read-only Student note rendering & Math dayOverride safety', () => {
  // Standardized labels
  assert.equal(getStatusLabel('not_started'), 'لم يبدأ');
  assert.equal(getStatusLabel('pending_review'), 'بانتظار المعلمة');
  assert.equal(getStatusLabel('auto_approved'), 'معتمد (تلقائيًا)');
  assert.equal(getStatusLabel('teacher_approved'), 'معتمد (من المعلمة)');

  // Teacher Bushra dashboard renders note input + 3 presets + save button on submitted Honey English without approve/return
  const bushra = STAFF_ACCOUNTS.find((a) => a.id === 'teacher_bushra')!;
  const supervisor = STAFF_ACCOUNTS.find((a) => a.role === 'supervisor')!;
  const honeyStudent = makeEmptyStudent('honey', '1001', 1);
  honeyStudent.days[1].english = {
    status: 'auto_approved',
    score: 100,
    awardedTier: 2,
    teacherNote: 'أحسنتِ يا بطلة',
    noteUpdatedBy: 'أ. بشرى الخلاقي',
    noteUpdatedAt: '2026-12-20T14:30:00.000Z',
  };

  const bushraHtml = renderToStaticMarkup(
    React.createElement(TeacherDashboard, {
      teacher: bushra,
      students: [honeyStudent],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: async () => undefined,
      onLogout: () => undefined,
    })
  );
  assert.ok(bushraHtml.includes('ملاحظة المعلمة'));
  assert.ok(bushraHtml.includes('أحسنتِ يا بطلة'));
  assert.ok(bushraHtml.includes('عمل رائع'));
  assert.ok(bushraHtml.includes('حاولي مرة أخرى، أنتِ قادرة'));
  assert.ok(bushraHtml.includes('حفظ وإرسال الملاحظة'));
  assert.ok(bushraHtml.includes('data-save-note-btn="true"'));
  assert.ok(!bushraHtml.includes('إعادة للمراجعة'));

  const supStudent = {
    ...honeyStudent,
    days: {
      ...honeyStudent.days,
      1: {
        ...honeyStudent.days[1],
        quran: {
          status: 'pending_review' as const,
          awardedTier: 1 as const,
        },
      },
    },
  };
  const supHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor,
      students: [supStudent],
      teachers: [],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: async () => undefined,
      onLogout: () => undefined,
    })
  );
  assert.ok(supHtml.includes('ملاحظة المعلمة'));
  assert.ok(supHtml.includes('حفظ وإرسال الملاحظة'));
  assert.ok(supHtml.includes('عمل رائع'));
  const supSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SupervisorDashboard.tsx'),
    'utf8'
  );
  assert.ok(supSrc.includes("subjectFilter === 'english'"));
  assert.ok(supSrc.includes("'save_note'"));

  // Student views render read-only note + teacher name + formatted time
  const honeyLessonHtml = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: honeyStudent,
      academySettings: openSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onSubmitAutoTask: async () => ({
        approved: false,
        score: 0,
        starsAwarded: 0,
        totalStars: 5,
        feedback: 'اختبار',
      }),
      onClose: () => undefined,
    })
  );
  assert.ok(honeyLessonHtml.includes('data-testid="honey-english-teacher-note"'));
  assert.ok(honeyLessonHtml.includes('أحسنتِ يا بطلة'));
  assert.ok(honeyLessonHtml.includes('أ. بشرى الخلاقي'));
  assert.ok(!honeyLessonHtml.includes('حفظ وإرسال الملاحظة'));

  const oceanStudent = makeEmptyStudent('ocean', '2001', 1);
  oceanStudent.days[1].english = { ...honeyStudent.days[1].english };
  const oceanLessonHtml = renderToStaticMarkup(
    React.createElement(OceanEnglishLessonView, {
      student: oceanStudent,
      academySettings: openSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onSubmitAutoTask: async () => ({
        approved: false,
        score: 0,
        starsAwarded: 0,
        totalStars: 5,
        feedback: 'اختبار',
      }),
      onClose: () => undefined,
    })
  );
  assert.ok(oceanLessonHtml.includes('data-testid="ocean-english-teacher-note"'));
  assert.ok(oceanLessonHtml.includes('أحسنتِ يا بطلة'));
  assert.ok(oceanLessonHtml.includes('أ. بشرى الخلاقي'));

  const homeHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: honeyStudent,
      academySettings: openSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onUpdateAvatar: () => undefined,
      onSubmitAutoTask: async () => ({
        approved: false,
        score: 0,
        starsAwarded: 0,
        totalStars: 5,
        feedback: 'اختبار',
      }),
      onUploadRecording: async () => ({
        uploaded: true,
        deduplicated: false,
        replacedPrevious: false,
        starsAwarded: 1,
        submissionId: '1001_1_noor',
        recording: {
          hasRecording: true,
          bucket: 'b',
          sha256: 'a'.repeat(64),
          mimeType: 'audio/webm',
          sizeBytes: 100,
          durationSec: 2,
          uploadedAt: '2026-12-20T00:00:00.000Z',
        },
        message: 'ok',
      }),
      onSubmitManualTask: async () => ({
        submitted: true,
        status: 'pending_review' as const,
        masteryVerified: false,
        awardedTier: 1 as const,
        starsAwarded: 1,
        totalStars: 6,
        alreadySubmitted: false,
        rewardMeaning: 'ok',
        feedback: 'ok',
      }),
      onLogout: () => undefined,
    })
  );
  assert.ok(homeHtml.includes('معتمد'));
  assert.ok(homeHtml.includes('لم يبدأ'));
  assert.ok(homeHtml.includes('أحسنتِ يا بطلة'));
  assert.ok(homeHtml.includes('أ. بشرى الخلاقي'));

  const dailyHtml = renderToStaticMarkup(
    React.createElement(DailyTasksModal, {
      student: honeyStudent,
      academySettings: openSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onTeleportToBuilding: () => undefined,
      onClose: () => undefined,
    })
  );
  assert.ok(dailyHtml.includes('أحسنتِ يا بطلة'));
  assert.ok(dailyHtml.includes('أ. بشرى الخلاقي'));

  // Math dayOverride safety check in KG3MathLessonView
  const kg3MathSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/KG3MathLessonView.tsx'),
    'utf8'
  );
  assert.match(
    kg3MathSrc,
    /onSubmitAutoTask\(\s*'math',\s*payload,\s*activeDay\s*\)/
  );
  assert.equal(kg3MathSrc.includes('أُضيفت +٣ نجوم أسطورية'), false);
});
