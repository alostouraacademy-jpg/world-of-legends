import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  DEFAULT_CORRECTION_TARGET,
  StudentProfileCorrectionModal,
  isSupervisorProfileCorrectionAuthorized,
  validateProfileCorrectionTarget,
} from '../src/components/StudentProfileCorrectionModal.tsx';
import { SupervisorDashboard } from '../src/components/SupervisorDashboard.tsx';
import { createEmptyDaysMap } from '../src/services/authSessionService.ts';
import type {
  StaffAccount,
  StudentRecord,
  TeacherUserSummary,
} from '../src/types/academy.ts';

const SUPERVISOR_ACCOUNT: StaffAccount = {
  id: 'supervisor_ruqayyah',
  name: 'أ. رقية',
  role: 'supervisor',
  title: 'المشرفة التعليمية',
  subjects: ['quran', 'noor', 'spelling', 'english', 'math'],
  classrooms: ['honey', 'ocean', 'fun', 'train'],
};

const TEACHER_ACCOUNT: StaffAccount = {
  id: 'teacher_yasmeen',
  name: 'أ. ياسمين',
  role: 'teacher',
  title: 'معلمة التهجي والإملاء',
  subjects: ['spelling'],
  classrooms: ['honey', 'train'],
};

const TEACHER_SUMMARY: TeacherUserSummary = {
  uid: 'uid_yasmeen',
  staffId: 'teacher_yasmeen',
  name: 'أ. ياسمين',
  title: 'معلمة التهجي والإملاء',
  active: true,
  subjects: ['spelling'],
  classrooms: ['honey', 'train'],
};

function makeStudent(overrides: Partial<StudentRecord> = {}): StudentRecord {
  return {
    id: '4011',
    authUid: 'stu_4011',
    name: 'بندر بوعيران',
    classroomId: 'train',
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#0EA5E9',
    },
    stars: 2,
    badges: ['بداية مميزة'],
    currentDay: 1,
    days: createEmptyDaysMap(),
    ...overrides,
  };
}

function makeApiStudent(overrides: { name?: string } = {}) {
  return {
    id: '4011',
    authUid: 'stu_4011',
    name: overrides.name ?? 'رغد بوعيران',
    classroomId: 'train' as const,
    avatar: {
      gender: 'girl' as const,
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F472B6',
      backpackColor: '#0EA5E9',
    },
    stars: 2,
    badges: ['بداية مميزة'],
    currentDay: 1,
  };
}

function hasDisabledAttribute(buttonTag: string): boolean {
  const withoutClasses = buttonTag.replace(/\sclass="[^"]*"/g, '');
  return /\bdisabled\b/.test(withoutClasses);
}

const noopReviewAsync = async () => undefined;

test('1. authorization helper allows only active supervisor role', () => {
  assert.equal(isSupervisorProfileCorrectionAuthorized(SUPERVISOR_ACCOUNT), true);
  assert.equal(
    isSupervisorProfileCorrectionAuthorized({ role: 'supervisor', active: true }),
    true
  );
  assert.equal(
    isSupervisorProfileCorrectionAuthorized({ role: 'supervisor', active: false }),
    false
  );
  assert.equal(isSupervisorProfileCorrectionAuthorized(TEACHER_ACCOUNT), false);
  assert.equal(isSupervisorProfileCorrectionAuthorized({ role: 'student' }), false);
  assert.equal(isSupervisorProfileCorrectionAuthorized(null), false);
  assert.equal(isSupervisorProfileCorrectionAuthorized(undefined), false);
});

test('2. validateProfileCorrectionTarget enforces role, ID 4011, classroom train, and literal current name', () => {
  const bandarCompact = makeStudent({ name: 'بندر بوعيران', classroomId: 'train' });
  const bandarSpaced = makeStudent({ name: 'بندر بو عيران', classroomId: 'train' });

  // Non-supervisor rejected
  assert.equal(
    validateProfileCorrectionTarget({
      actor: TEACHER_ACCOUNT,
      students: [bandarCompact],
    }).ok,
    false
  );

  // Inactive supervisor rejected
  assert.equal(
    validateProfileCorrectionTarget({
      actor: { role: 'supervisor', active: false },
      students: [bandarCompact],
    }).ok,
    false
  );

  // Missing 4011 rejected
  const missingResult = validateProfileCorrectionTarget({
    actor: SUPERVISOR_ACCOUNT,
    students: [makeStudent({ id: '4010' })],
  });
  assert.equal(missingResult.ok, false);
  assert.ok(missingResult.error?.includes('4011'));

  // Wrong classroom rejected (honey / ocean / fun)
  for (const wrongClass of ['honey', 'ocean', 'fun'] as const) {
    const classResult = validateProfileCorrectionTarget({
      actor: SUPERVISOR_ACCOUNT,
      students: [makeStudent({ classroomId: wrongClass })],
    });
    assert.equal(classResult.ok, false);
    assert.ok(classResult.error?.includes('4011'));
  }

  // Literal name mismatches rejected (including double space and already-corrected name)
  for (const badName of ['رغد بوعيران', 'بندر  بوعيران', ' بندر بوعيران', 'طالب آخر']) {
    const nameResult = validateProfileCorrectionTarget({
      actor: SUPERVISOR_ACCOUNT,
      students: [makeStudent({ name: badName })],
    });
    assert.equal(nameResult.ok, false, `Expected rejection for "${badName}"`);
  }

  // Both exact literal Arabic forms accepted and preserved verbatim
  const okCompact = validateProfileCorrectionTarget({
    actor: SUPERVISOR_ACCOUNT,
    students: [bandarCompact],
  });
  assert.equal(okCompact.ok, true);
  assert.equal(okCompact.exactCurrentName, 'بندر بوعيران');
  assert.equal(okCompact.classroomId, 'train');
  assert.equal(okCompact.newName, 'رغد بوعيران');
  assert.equal(okCompact.newGender, 'girl');

  const okSpaced = validateProfileCorrectionTarget({
    actor: SUPERVISOR_ACCOUNT,
    students: [bandarSpaced],
  });
  assert.equal(okSpaced.ok, true);
  assert.equal(okSpaced.exactCurrentName, 'بندر بو عيران');
  assert.equal(okSpaced.classroomId, 'train');
  assert.equal(okSpaced.newName, DEFAULT_CORRECTION_TARGET.newName);
  assert.equal(okSpaced.newGender, DEFAULT_CORRECTION_TARGET.newGender);
});

test('3. StudentProfileCorrectionModal hides when closed or unauthorized and performs zero automatic write on open', () => {
  let writeCalls = 0;
  const spyUpdate = async () => {
    writeCalls += 1;
    return {
      updated: true,
      previousName: 'بندر بوعيران',
      previousGender: 'boy' as const,
      avatarUpdated: true,
      authDisplayNameUpdated: true,
      auditLogId: 'audit_1',
      student: makeApiStudent({ name: 'رغد بوعيران' }),
    };
  };

  // Closed modal renders nothing
  const closedHtml = renderToStaticMarkup(
    React.createElement(StudentProfileCorrectionModal, {
      isOpen: false,
      actor: SUPERVISOR_ACCOUNT,
      students: [makeStudent()],
      syncReady: true,
      onConfirmUpdate: spyUpdate,
      onClose: () => undefined,
    })
  );
  assert.equal(closedHtml, '');

  // Teacher passed directly renders nothing
  const teacherHtml = renderToStaticMarkup(
    React.createElement(StudentProfileCorrectionModal, {
      isOpen: true,
      actor: TEACHER_ACCOUNT,
      students: [makeStudent()],
      syncReady: true,
      onConfirmUpdate: spyUpdate,
      onClose: () => undefined,
    })
  );
  assert.equal(teacherHtml, '');

  // Valid supervisor open renders preview with enabled confirm button and zero PIN/token inputs
  const openHtml = renderToStaticMarkup(
    React.createElement(StudentProfileCorrectionModal, {
      isOpen: true,
      actor: SUPERVISOR_ACCOUNT,
      students: [makeStudent({ name: 'بندر بو عيران' })],
      syncReady: true,
      onConfirmUpdate: spyUpdate,
      onClose: () => undefined,
    })
  );
  assert.equal(writeCalls, 0);
  assert.ok(openHtml.includes('data-testid="modal-profile-correction"'));
  assert.ok(openHtml.includes('data-testid="profile-correction-preview"'));
  assert.ok(openHtml.includes('4011'));
  assert.ok(openHtml.includes('train'));
  assert.ok(openHtml.includes('بندر بو عيران'));
  assert.ok(openHtml.includes('رغد بوعيران'));
  assert.ok(openHtml.includes('بنت (girl)'));
  assert.ok(openHtml.includes('data-testid="btn-confirm-profile-correction"'));
  assert.equal(
    /<input\b/i.test(openHtml),
    false,
    'Modal must not ask for PIN or Bearer Token inputs'
  );

  const confirmTagMatch = openHtml.match(
    /<button[^>]*data-testid="btn-confirm-profile-correction"[^>]*>/
  );
  assert.ok(confirmTagMatch, 'Confirm button must exist');
  assert.equal(
    hasDisabledAttribute(confirmTagMatch[0]),
    false,
    'Confirm button should be enabled when target matches and syncReady is true'
  );
});

test('4. StudentProfileCorrectionModal disables confirm button on mismatch, missing 4011, or !syncReady', () => {
  const cases: Array<{
    label: string;
    students: StudentRecord[];
    syncReady: boolean;
    expectErrorAlert: boolean;
  }> = [
    {
      label: 'sync not ready',
      students: [makeStudent()],
      syncReady: false,
      expectErrorAlert: false,
    },
    {
      label: 'missing 4011',
      students: [makeStudent({ id: '4012' })],
      syncReady: true,
      expectErrorAlert: true,
    },
    {
      label: 'wrong classroom',
      students: [makeStudent({ classroomId: 'honey' })],
      syncReady: true,
      expectErrorAlert: true,
    },
    {
      label: 'name mismatch',
      students: [makeStudent({ name: 'رغد بوعيران' })],
      syncReady: true,
      expectErrorAlert: true,
    },
  ];

  for (const tc of cases) {
    let called = 0;
    const html = renderToStaticMarkup(
      React.createElement(StudentProfileCorrectionModal, {
        isOpen: true,
        actor: SUPERVISOR_ACCOUNT,
        students: tc.students,
        syncReady: tc.syncReady,
        onConfirmUpdate: async () => {
          called += 1;
          throw new Error('Should never be called');
        },
        onClose: () => undefined,
      })
    );
    assert.equal(called, 0, `${tc.label}: must not invoke update on render`);
    const confirmTagMatch = html.match(
      /<button[^>]*data-testid="btn-confirm-profile-correction"[^>]*>/
    );
    assert.ok(confirmTagMatch, `${tc.label}: confirm button should render`);
    assert.equal(
      hasDisabledAttribute(confirmTagMatch[0]),
      true,
      `${tc.label}: confirm button must be disabled`
    );
    assert.equal(
      html.includes('data-testid="profile-correction-validation-error"'),
      tc.expectErrorAlert,
      `${tc.label}: validation error alert state mismatch`
    );
  }
});

test('5. SupervisorDashboard shows correction trigger ONLY for active supervisor role', () => {
  const supHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor: SUPERVISOR_ACCOUNT,
      students: [makeStudent()],
      teachers: [TEACHER_SUMMARY],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: noopReviewAsync,
      onLogout: () => undefined,
    })
  );
  assert.ok(supHtml.includes('data-testid="btn-open-profile-correction"'));
  assert.ok(supHtml.includes('تصحيح اسم/شخصية طالب (4011)'));

  const teacherHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor: TEACHER_ACCOUNT,
      students: [makeStudent()],
      teachers: [TEACHER_SUMMARY],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: noopReviewAsync,
      onLogout: () => undefined,
    })
  );
  assert.equal(teacherHtml.includes('data-testid="btn-open-profile-correction"'), false);

  const inactiveSupHtml = renderToStaticMarkup(
    React.createElement(SupervisorDashboard, {
      supervisor: { ...SUPERVISOR_ACCOUNT, active: false } as StaffAccount,
      students: [makeStudent()],
      teachers: [TEACHER_SUMMARY],
      syncReady: true,
      sessionReviewEvents: [],
      onReviewTask: noopReviewAsync,
      onLogout: () => undefined,
    })
  );
  assert.equal(inactiveSupHtml.includes('data-testid="btn-open-profile-correction"'), false);
});

test('6. modal enforces duplicate-submit lock and has no automatic write effect', () => {
  const modalPath = path.resolve(
    process.cwd(),
    'src/components/StudentProfileCorrectionModal.tsx'
  );
  const src = fs.readFileSync(modalPath, 'utf8');

  // Must not trigger onConfirmUpdate inside any useEffect
  assert.equal(
    /useEffect\s*\(/.test(src),
    false,
    'Modal must not use useEffect that could trigger automatic writes'
  );

  // Must enforce single-flight lock + submitting + success guard
  assert.ok(src.includes('submitLockRef.current'));
  assert.ok(src.includes('submitLockRef.current = true;'));
  assert.ok(src.includes('submitLockRef.current = false;'));
  assert.ok(src.includes("result?.type === 'success'"));
  assert.ok(src.includes('onClick={() => void handleConfirm()}'));

  // Must use authenticated supervisor session API in SupervisorDashboard
  const dashboardPath = path.resolve(
    process.cwd(),
    'src/components/SupervisorDashboard.tsx'
  );
  const dashSrc = fs.readFileSync(dashboardPath, 'utf8');
  assert.ok(dashSrc.includes('apiClient.updateStudentProfileBySupervisor'));
  assert.ok(dashSrc.includes('<StudentProfileCorrectionModal'));
});
