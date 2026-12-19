import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Firestore } from 'firebase/firestore';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { SpellingLessonView } from '../src/components/SpellingLessonView.tsx';
import {
  DEFAULT_ACADEMY_ACCESS_SETTINGS,
  classifyAcademySettingsError,
  type AcademyAccessSettings,
} from '../src/services/academySettingsService.ts';
import {
  classifySpellingSettingsError,
  createSpellingSettingsService,
  type SpellingSettingsSyncError,
} from '../src/services/spellingSettingsService.ts';
import type {
  ClassroomId,
  DailyTasksMap,
  SpellingAccessSettings,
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
    id: '2001',
    authUid: 'student_uid_2001',
    name: 'بطل التهجي',
    classroomId,
    avatar: {
      gender: 'girl',
      outfitColor: '#DB2777',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#2563EB',
    },
    stars: 4,
    badges: [],
    currentDay,
    days,
  };
}

const noopAsync = async () => undefined;

function renderHome(params: {
  academySettings: AcademyAccessSettings;
  academySettingsLoaded?: boolean;
  academySettingsError?: string | null;
  onRetryAcademySettings?: () => void;
}) {
  return renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: makeStudent('honey', 2),
      academySettings: params.academySettings,
      academySettingsLoaded: params.academySettingsLoaded ?? true,
      academySettingsError: params.academySettingsError,
      onRetryAcademySettings: params.onRetryAcademySettings,
      onUpdateAvatar: noopAsync,
      onSelectDay: noopAsync,
      onSubmitAutoTask: async () => ({
        approved: true,
        score: 100,
        starsAwarded: 0,
        feedback: 'ok',
      }),
      onSubmitManualTask: async () => ({
        submitted: true,
        status: 'pending_review' as const,
        masteryVerified: false,
        awardedTier: 1,
        starsAwarded: 0,
        totalStars: 4,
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
          sha256: 'abc',
          uploadedAt: '2026-12-18T00:00:00Z',
          hasRecording: true,
        },
      }),
      onLogout: () => undefined,
    })
  );
}

test('classifySpellingSettingsError distinguishes permission-denied, unavailable, and other errors', () => {
  const perm = classifySpellingSettingsError({ code: 'permission-denied' });
  assert.equal(perm.code, 'permission-denied');
  assert.ok(perm.message.includes('permission-denied'));

  const unavail = classifySpellingSettingsError({ code: 'unavailable' });
  assert.equal(unavail.code, 'unavailable');
  assert.ok(unavail.message.includes('unavailable'));

  const other = classifySpellingSettingsError({ code: 'deadline-exceeded' });
  assert.equal(other.code, 'unknown');
  assert.ok(other.message.includes('إعادة المحاولة'));

  const primitive = classifySpellingSettingsError(new Error('network drop'));
  assert.equal(primitive.code, 'unknown');
});

test('spellingSettingsService surfaces onSnapshot errors and config errors instead of swallowing them', () => {
  // 1. Firestore init failure emits closed default + config-error
  const configReceivedData: SpellingAccessSettings[] = [];
  const configReceivedErrors: Array<{
    message: string;
    error?: SpellingSettingsSyncError;
  }> = [];

  const brokenService = createSpellingSettingsService({
    getDb: () => {
      throw new Error('Firebase config missing');
    },
  });

  brokenService.subscribeToSpellingAccessSettings({
    onData: (s) => configReceivedData.push(s),
    onError: (message, error) => configReceivedErrors.push({ message, error }),
  });

  assert.equal(configReceivedData.length, 1);
  assert.equal(configReceivedData[0].maxOpenDay, 0);
  assert.deepEqual(configReceivedData[0].openedDays, []);
  assert.equal(configReceivedErrors.length, 1);
  assert.equal(configReceivedErrors[0].error?.code, 'config-error');

  // 2. onSnapshot permission-denied, unavailable, unknown
  for (const [fsCode, expectedCode] of [
    ['permission-denied', 'permission-denied'],
    ['unavailable', 'unavailable'],
    ['internal', 'unknown'],
  ] as const) {
    const errors: Array<{ message: string; error?: SpellingSettingsSyncError }> =
      [];
    const dataEvents: SpellingAccessSettings[] = [];

    const service = createSpellingSettingsService({
      getDb: () => ({}) as Firestore,
      doc: ((_db: unknown, col: string, id: string) => ({
        path: `${col}/${id}`,
      })) as never,
      onSnapshot: ((
        _ref: unknown,
        _onNext: (snap: unknown) => void,
        onErr: (err: unknown) => void
      ) => {
        onErr({ code: fsCode, message: `Simulated ${fsCode}` });
        return () => undefined;
      }) as never,
    });

    service.subscribeToSpellingAccessSettings({
      onData: (s) => dataEvents.push(s),
      onError: (message, error) => errors.push({ message, error }),
    });

    assert.equal(dataEvents.length, 0, `${fsCode} must not emit fake open data`);
    assert.equal(errors.length, 1);
    assert.equal(errors[0].error?.code, expectedCode);
    assert.ok(errors[0].message.length > 0);
  }

  // 3. Valid snapshot & missing document snapshot
  const successEvents: SpellingAccessSettings[] = [];
  const successErrors: string[] = [];
  const okService = createSpellingSettingsService({
    getDb: () => ({}) as Firestore,
    doc: ((_db: unknown, col: string, id: string) => ({
      path: `${col}/${id}`,
    })) as never,
    onSnapshot: ((_ref: unknown, onNext: (snap: unknown) => void) => {
      onNext({
        exists: () => false,
        data: () => undefined,
      });
      onNext({
        exists: () => true,
        data: () => ({
          maxOpenDay: 2,
          openedDays: [1, 2],
          updatedByName: 'أ. رقية أحمد',
        }),
      });
      return () => undefined;
    }) as never,
  });

  okService.subscribeToSpellingAccessSettings({
    onData: (s) => successEvents.push(s),
    onError: (msg) => successErrors.push(msg),
  });

  assert.equal(successErrors.length, 0);
  assert.equal(successEvents.length, 2);
  assert.equal(successEvents[0].maxOpenDay, 0);
  assert.equal(successEvents[1].maxOpenDay, 2);
  assert.deepEqual(successEvents[1].openedDays, [1, 2]);
});

test('App.tsx handles academySettingsService errors without silent swallowing and gates student view safely', () => {
  const appSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/App.tsx'),
    'utf8'
  );
  assert.ok(appSrc.includes('academySettingsLoaded'));
  assert.ok(appSrc.includes('academySettingsError'));
  assert.ok(appSrc.includes('academySettingsRetrySeq'));
  assert.ok(appSrc.includes('handleRetryAcademySettings'));
  assert.ok(appSrc.includes('safeStudentAcademySettings'));
  assert.ok(!appSrc.includes('onError: () => {'));
});

test('Student UI keeps all Spelling days closed and displays error + retry when Firestore fails', () => {
  const permErr = classifyAcademySettingsError({
    code: 'permission-denied',
  }).message;

  const staleOpenSettings: AcademyAccessSettings = {
    openedDays: [1, 2, 3],
    updatedAt: '2026-12-18T00:00:00.000Z',
    updatedByName: 'أ. رقية أحمد',
  };

  // ClassroomHomeView hides open-day claim and displays retry banner on error
  const errorHomeHtml = renderHome({
    academySettings: staleOpenSettings,
    academySettingsLoaded: true,
    academySettingsError: permErr,
    onRetryAcademySettings: () => undefined,
  });
  assert.ok(!errorHomeHtml.includes('الأيام المفتوحة الآن:'));
  assert.ok(errorHomeHtml.includes('تعذر التحقق من حالة الفتح'));
  assert.ok(errorHomeHtml.includes('data-academy-settings-status="error"'));
  assert.ok(errorHomeHtml.includes('data-academy-settings-retry="true"'));
  assert.ok(errorHomeHtml.includes('إعادة المحاولة'));
  assert.ok(errorHomeHtml.includes('permission-denied'));

  // ClassroomHomeView normal state still displays open status with no error banner
  const okHomeHtml = renderHome({
    academySettings: {
      ...staleOpenSettings,
      openedDays: [1],
    },
    academySettingsLoaded: true,
    academySettingsError: null,
  });
  assert.ok(okHomeHtml.includes('الأيام المفتوحة الآن: ١'));
  assert.ok(!okHomeHtml.includes('data-academy-settings-status="error"'));

  // SpellingLessonView keeps all 10 days locked and renders error alert with retry
  const errorLessonHtml = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('ocean', 2),
      academySettings: staleOpenSettings,
      academySettingsLoaded: true,
      academySettingsError: permErr,
      onRetryAcademySettings: () => undefined,
      onClose: () => undefined,
    })
  );
  assert.ok(errorLessonHtml.includes('data-spelling-settings-error="true"'));
  assert.ok(errorLessonHtml.includes('data-spelling-settings-retry="true"'));
  assert.ok(errorLessonHtml.includes('data-academy-settings-retry="true"'));
  assert.ok(errorLessonHtml.includes('إعادة المحاولة'));
  assert.ok(!errorLessonHtml.includes('data-spelling-slide="video"'));
  assert.ok(!errorLessonHtml.includes('<iframe'));
  for (let d = 1; d <= 10; d++) {
    assert.ok(
      errorLessonHtml.includes(`data-spelling-day="${d}" data-day-locked="true" disabled=""`),
      `Day ${d} must remain locked on Firestore error`
    );
  }

  // Normal locked state (no error, openedDays = []) renders standard locked card without error alert
  const normalLockedHtml = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('ocean', 1),
      academySettings: DEFAULT_ACADEMY_ACCESS_SETTINGS,
      academySettingsLoaded: true,
      academySettingsError: null,
      onClose: () => undefined,
    })
  );
  assert.ok(normalLockedHtml.includes('data-spelling-locked-state="true"'));
  assert.ok(!normalLockedHtml.includes('data-spelling-settings-error="true"'));
});
