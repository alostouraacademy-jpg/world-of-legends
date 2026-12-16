import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { LoginScreen } from '../src/components/LoginScreen.tsx';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { StudentDesignPreview } from '../src/components/StudentDesignPreview.tsx';
import { TeacherDashboard } from '../src/components/TeacherDashboard.tsx';
import { SupervisorDashboard } from '../src/components/SupervisorDashboard.tsx';
import {
  APPROVED_SITE_VOICES,
  VoiceTestingDrawer,
  isSupervisorVoiceTestingAuthorized,
} from '../src/components/VoiceTestingDrawer.tsx';
import {
  createAuthSessionService,
  AuthSessionError,
} from '../src/services/authSessionService.ts';
import type {
  ClassroomId,
  DailyTasksMap,
  StaffAccount,
  StudentRecord,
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
    id: `phase3_${classroomId}`,
    name: `طالب ${classroomId}`,
    classroomId,
    avatar: {
      gender: 'girl',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 6,
    badges: [],
    currentDay,
    days,
  };
}

const SUPERVISOR_ACCOUNT: StaffAccount = {
  id: 'supervisor_main',
  uid: 'sup_uid_1',
  name: 'الأستاذة رقية',
  title: 'المشرفة العامة على الأكاديمية',
  role: 'supervisor',
  subjects: ['english', 'noor', 'quran', 'math', 'spelling'],
  classrooms: ['honey', 'ocean', 'fun', 'train'],
};

const TEACHER_ACCOUNT: StaffAccount = {
  id: 'teacher_yasmin',
  uid: 'teacher_uid_1',
  name: 'الأستاذة ياسمين',
  title: 'معلمة فصل العسل',
  role: 'teacher',
  subjects: ['noor', 'quran', 'spelling'],
  classrooms: ['honey'],
};

const noopAsync = async () => undefined;
const noopAuto = async () => ({
  approved: true,
  status: 'auto_approved' as const,
  score: 100,
  starsAwarded: 2,
  totalStars: 8,
  badges: [],
  feedback: 'أحسنت',
});
const noopManual = async () => ({
  submitted: true,
  status: 'pending_review' as const,
  starsAwarded: 1,
  totalStars: 7,
  awardedTier: 1,
  masteryVerified: false,
  alreadySubmitted: false,
  rewardMeaning: 'نجمة إرسال',
  feedback: 'تم الإرسال',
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
    durationSec: 5,
    sha256: 'abc',
    uploadedAt: '2026-12-16T00:00:00Z',
    hasRecording: true,
  },
});

test('1. VoiceTestingDrawer is strictly excluded from LoginScreen, StudentDesignPreview, ClassroomHomeView (all 4 classrooms), and TeacherDashboard', () => {
  // Check source imports across all non-supervisor components
  for (const rel of [
    'src/components/LoginScreen.tsx',
    'src/components/ClassroomHomeView.tsx',
    'src/components/TeacherDashboard.tsx',
    'src/components/StudentDesignPreview.tsx',
  ]) {
    const src = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    assert.equal(
      src.includes('VoiceTestingDrawer'),
      false,
      `${rel} must NOT reference or import VoiceTestingDrawer`
    );
  }

  // Guest / LoginScreen render
  const loginHtml = renderToStaticMarkup(React.createElement(LoginScreen, {}));
  assert.equal(loginHtml.includes('اختبار أصوات المنصة'), false);
  assert.equal(loginHtml.includes('تجربة أصوات الموقع'), false);
  assert.equal(loginHtml.includes('منصة تجربة التسجيلات الصوتية'), false);

  // StudentDesignPreview render
  const previewHtml = renderToStaticMarkup(
    React.createElement(StudentDesignPreview, { onExitPreview: () => undefined })
  );
  assert.equal(previewHtml.includes('أصوات المنصة'), false);
  assert.equal(previewHtml.includes('اختبار أصوات المنصة'), false);
  assert.equal(previewHtml.includes('كتم الصوت'), true);

  // All 4 student classrooms render
  for (const cid of ['honey', 'ocean', 'fun', 'train'] as const) {
    const homeHtml = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(cid, 1),
        onUpdateAvatar: noopAsync,
        onSelectDay: noopAsync,
        onSubmitAutoTask: noopAuto,
        onSubmitManualTask: noopManual,
        onUploadRecording: noopUpload,
        onLogout: () => undefined,
      })
    );
    assert.equal(homeHtml.includes('أصوات المنصة'), false, `${cid} leaked voice drawer label`);
    assert.equal(homeHtml.includes('اختبار أصوات المنصة'), false, `${cid} leaked drawer trigger`);
    assert.equal(homeHtml.includes('تجربة أصوات الموقع'), false, `${cid} leaked aria label`);
    assert.equal(homeHtml.includes('كتم الصوت'), true, `${cid} must keep mute button`);
  }

  // Teacher dashboard render
  const teacherHtml = renderToStaticMarkup(
    React.createElement(TeacherDashboard, {
      teacher: TEACHER_ACCOUNT,
      students: [makeStudent('honey', 1)],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: noopAsync,
      onLogout: () => undefined,
    })
  );
  assert.equal(teacherHtml.includes('btn-supervisor-voice-testing'), false);
  assert.equal(teacherHtml.includes('اختبار أصوات المنصة'), false);
  assert.equal(teacherHtml.includes('منصة تجربة التسجيلات الصوتية'), false);
});

test('2. SupervisorDashboard renders voice testing trigger ONLY for verified supervisor role and rejects forged teacher/student actors', () => {
  const supervisorHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor: SUPERVISOR_ACCOUNT,
      students: [],
      teachers: [],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: noopAsync,
      onLogout: () => undefined,
    })
  );
  assert.ok(supervisorHtml.includes('data-testid="btn-supervisor-voice-testing"'));
  assert.ok(supervisorHtml.includes('اختبار أصوات المنصة (١٤)'));

  // Even if non-supervisor actor is erroneously passed into SupervisorDashboard, trigger is suppressed
  const forgedTeacherInSupervisorHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor: TEACHER_ACCOUNT,
      students: [],
      teachers: [],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: noopAsync,
      onLogout: () => undefined,
    })
  );
  assert.equal(forgedTeacherInSupervisorHtml.includes('data-testid="btn-supervisor-voice-testing"'), false);
  assert.equal(forgedTeacherInSupervisorHtml.includes('اختبار أصوات المنصة (١٤)'), false);
});

test('3. Direct attempt to open VoiceTestingDrawer without verified supervisor role is rejected defensively', () => {
  assert.equal(isSupervisorVoiceTestingAuthorized(SUPERVISOR_ACCOUNT), true);
  assert.equal(isSupervisorVoiceTestingAuthorized({ role: 'supervisor', active: false }), false);
  assert.equal(isSupervisorVoiceTestingAuthorized(TEACHER_ACCOUNT), false);
  assert.equal(isSupervisorVoiceTestingAuthorized({ role: 'student' }), false);
  assert.equal(isSupervisorVoiceTestingAuthorized({ role: 'guest' }), false);
  assert.equal(isSupervisorVoiceTestingAuthorized(null), false);
  assert.equal(isSupervisorVoiceTestingAuthorized(undefined), false);

  const unauthorizedActors = [
    undefined,
    null,
    { role: 'guest' },
    { role: 'student' },
    TEACHER_ACCOUNT,
    { role: 'supervisor', active: false },
  ];

  for (const actor of unauthorizedActors) {
    const rejectedHtml = renderToStaticMarkup(
      React.createElement(VoiceTestingDrawer, {
        isOpen: true,
        actor,
        onClose: () => undefined,
      })
    );
    assert.ok(
      rejectedHtml.includes('data-testid="voice-testing-access-denied"'),
      `Expected access denied view for actor=${JSON.stringify(actor)}`
    );
    assert.ok(rejectedHtml.includes('تم رفض الوصول إلى لوحة اختبار الأصوات'));
    assert.equal(rejectedHtml.includes('استماع للتسجيل'), false);
    for (const clip of APPROVED_SITE_VOICES) {
      assert.equal(
        rejectedHtml.includes(`>${clip.key}<`),
        false,
        `Denied drawer must NOT expose clip key ${clip.key}`
      );
    }
  }

  // Authorized supervisor sees all 14 voices cleanly
  const authorizedHtml = renderToStaticMarkup(
    React.createElement(VoiceTestingDrawer, {
      isOpen: true,
      actor: SUPERVISOR_ACCOUNT,
      onClose: () => undefined,
    })
  );
  assert.equal(authorizedHtml.includes('data-testid="voice-testing-access-denied"'), false);
  assert.equal(APPROVED_SITE_VOICES.length, 14);
  for (const clip of APPROVED_SITE_VOICES) {
    assert.ok(authorizedHtml.includes(`>${clip.key}<`), `Missing clip ${clip.key}`);
  }
});

test('4. Trusted authSessionService verifies supervisor claims + users/{uid} record and rejects teacher/mismatched accounts', async () => {
  let signOutCount = 0;

  const makeMockUser = (
    uid: string,
    email: string,
    claims: Record<string, unknown>
  ) => ({
    uid,
    email,
    displayName: 'مستخدم الاختبار',
    getIdTokenResult: async () => ({ claims }),
  });

  const usersStore: Record<string, Record<string, unknown>> = {
    sup_uid_ok: {
      active: true,
      role: 'supervisor',
      staffId: 'supervisor_main',
      claimsVersion: 2,
      name: 'الأستاذة رقية',
      title: 'المشرفة العامة',
    },
    teacher_uid_ok: {
      active: true,
      role: 'teacher',
      staffId: 'teacher_yasmin',
      claimsVersion: 1,
      name: 'الأستاذة ياسمين',
      classrooms: ['honey', 'train'],
      subjects: ['noor', 'quran', 'spelling'],
    },
  };

  let nextSignedInUser = makeMockUser('sup_uid_ok', 'sup@academy.test', {
    role: 'supervisor',
    staffId: 'supervisor_main',
    claimsVersion: 2,
  });

  const mockAuth: { currentUser: unknown } = { currentUser: null };

  const service = createAuthSessionService({
    isConfigured: () => ({ configured: true }),
    getAuth: () => mockAuth as never,
    getDb: () => ({}) as never,
    signOut: async () => {
      mockAuth.currentUser = null;
      signOutCount++;
    },
    doc: ((_db: unknown, col: string, id: string) => ({ col, id })) as never,
    getDoc: (async (ref: { col: string; id: string }) => {
      const data = ref.col === 'users' ? usersStore[ref.id] : undefined;
      return {
        exists: () => Boolean(data),
        data: () => data,
      };
    }) as never,
    signInWithEmailAndPassword: (async () => {
      mockAuth.currentUser = nextSignedInUser;
      return {
        user: nextSignedInUser,
      };
    }) as never,
  });

  // 1) Verified supervisor passes Claims + Firestore verification
  const supSession = await service.signInStaff('supervisor', 'sup@academy.test', 'Pass1234');
  assert.equal(supSession.role, 'supervisor');
  if (supSession.role === 'supervisor') {
    assert.equal(supSession.staff.role, 'supervisor');
    assert.equal(isSupervisorVoiceTestingAuthorized(supSession.staff), true);
  }

  // 2) Teacher attempting Supervisor portal is rejected and forced to signOut
  nextSignedInUser = makeMockUser('teacher_uid_ok', 'teacher@academy.test', {
    role: 'teacher',
    staffId: 'teacher_yasmin',
    claimsVersion: 1,
    classrooms: ['honey', 'train'],
    subjects: ['noor', 'quran', 'spelling'],
  });

  await assert.rejects(
    () => service.signInStaff('supervisor', 'teacher@academy.test', 'Pass1234'),
    (err: unknown) => err instanceof AuthSessionError && err.code === 'ROLE_PORTAL_MISMATCH'
  );
  assert.equal(signOutCount, 1);

  // 3) Teacher signing into Teacher portal receives role === 'teacher' (cannot authorize VoiceTestingDrawer)
  const teacherSession = await service.signInStaff('teacher', 'teacher@academy.test', 'Pass1234');
  assert.equal(teacherSession.role, 'teacher');
  if (teacherSession.role === 'teacher') {
    assert.equal(isSupervisorVoiceTestingAuthorized(teacherSession.staff), false);
  }
});
