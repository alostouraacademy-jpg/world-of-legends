import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ClassroomHomeView,
} from '../src/components/ClassroomHomeView.tsx';
import {
  SpellingLessonView,
  getSpellingClassroomTheme,
  isSpellingDayUnlocked,
  resolveGoogleDriveVideoUrls,
} from '../src/components/SpellingLessonView.tsx';
import {
  UNIFIED_SPELLING_DAYS,
  getSpellingCurriculumForClassroom,
  getSpellingDayLesson,
} from '../src/data/spellingCurriculum.ts';
import type {
  ClassroomId,
  DailyTasksMap,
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
    id: `test_${classroomId}`,
    name: `بطل ${classroomId}`,
    classroomId,
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 10,
    badges: [],
    currentDay,
    days,
  };
}

const noopAsync = async () => undefined;

test('1. All 4 classrooms share identical 10-day videos and order from unified spellingCurriculum.ts', () => {
  const classrooms: ClassroomId[] = ['honey', 'ocean', 'fun', 'train'];
  assert.equal(UNIFIED_SPELLING_DAYS.length, 10);

  for (const cid of classrooms) {
    const cur = getSpellingCurriculumForClassroom(cid);
    assert.equal(cur.classroomId, cid);
    assert.equal(cur.days.length, 10);

    for (let day = 1; day <= 10; day++) {
      const lesson = getSpellingDayLesson(cid, day);
      const base = UNIFIED_SPELLING_DAYS[day - 1];
      assert.ok(lesson);
      assert.equal(lesson.day, base.day);
      assert.equal(lesson.titleAr, base.titleAr);
      assert.equal(lesson.subtitleAr, base.subtitleAr);
      assert.equal(lesson.googleDriveVideoUrl, base.googleDriveVideoUrl);
      assert.equal(lesson.googleDriveVideoUrl, '');
      assert.deepEqual(lesson.focusLetters, []);
      assert.deepEqual(lesson.sampleWords, []);
    }
  }
});

test('2. ClassroomHomeView renders Spelling card for all 4 classrooms without cross-classroom access', () => {
  const cases: { id: ClassroomId; expectedLabel: string; forbidden: string[] }[] = [
    {
      id: 'honey',
      expectedLabel: 'فصل العسل',
      forbidden: ['فصل المحيط', 'فصل مملكة المرح', 'فصل القطار'],
    },
    {
      id: 'ocean',
      expectedLabel: 'فصل المحيط',
      forbidden: ['فصل العسل', 'فصل مملكة المرح', 'فصل القطار'],
    },
    {
      id: 'fun',
      expectedLabel: 'فصل مملكة المرح',
      forbidden: ['فصل العسل', 'فصل المحيط', 'فصل القطار'],
    },
    {
      id: 'train',
      expectedLabel: 'فصل القطار',
      forbidden: ['فصل العسل', 'فصل المحيط', 'فصل مملكة المرح'],
    },
  ];

  for (const c of cases) {
    const student = makeStudent(c.id, 1);
    const html = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student,
        onUpdateAvatar: noopAsync,
        onSelectDay: noopAsync,
        onSubmitAutoTask: async () => ({
          approved: true,
          status: 'auto_approved' as const,
          score: 100,
          starsAwarded: 0,
          totalStars: 10,
          badges: [],
          feedback: 'ممتاز',
        }),
        onSubmitManualTask: async () => ({
          submitted: true,
          status: 'pending_review' as const,
          starsAwarded: 0,
          totalStars: 10,
          awardedTier: 1,
          masteryVerified: false,
          alreadySubmitted: false,
          rewardMeaning: 'نجمة إرسال',
          feedback: 'تم الإرسال',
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
            sizeBytes: 1000,
            durationSec: 5,
            sha256: 'abc',
            uploadedAt: '2026-12-15T00:00:00Z',
            hasRecording: true,
          },
        }),
        onLogout: () => undefined,
      })
    );

    assert.ok(html.includes('data-subject-button="spelling"'));
    assert.ok(html.includes('التهجي'));
    assert.ok(html.includes(c.expectedLabel));
    for (const forbidden of c.forbidden) {
      assert.ok(!html.includes(forbidden), `${c.id} leaked classroom ${forbidden}`);
    }
  }
});

test('3. SpellingLessonView applies classroom identity & palette cleanly for all 4 classrooms', () => {
  const expectedThemes: Record<ClassroomId, { label: string; primary: string; accent: string }> = {
    honey: { label: 'بني وذهبي', primary: '#78350F', accent: '#D97706' },
    ocean: { label: 'أزرق وتركواز', primary: '#0284C7', accent: '#0D9488' },
    fun: { label: 'وردي وأزرق', primary: '#DB2777', accent: '#2563EB' },
    train: { label: 'أزرق وأبيض', primary: '#1E3A8A', accent: '#2563EB' },
  };

  for (const cid of ['honey', 'ocean', 'fun', 'train'] as const) {
    const theme = getSpellingClassroomTheme(cid);
    assert.equal(theme.paletteLabel, expectedThemes[cid].label);
    assert.equal(theme.primaryColor, expectedThemes[cid].primary);
    assert.equal(theme.accentColor, expectedThemes[cid].accent);

    const html = renderToStaticMarkup(
      React.createElement(SpellingLessonView, {
        student: makeStudent(cid, 1),
        academySettings: {
          openedDays: [1],
          updatedAt: null,
          updatedByName: null,
        },
        academySettingsLoaded: true,
        onSelectDay: noopAsync,
        onClose: () => undefined,
      })
    );

    assert.ok(html.includes(theme.nameAr));
    assert.ok(html.includes(theme.paletteLabel));
    assert.ok(html.includes(theme.primaryColor));
    assert.ok(html.includes('data-spelling-empty-video="true"'));
    assert.ok(html.includes('لم يُضف رابط فيديو الدرس بعد'));
    assert.ok(!html.includes('<iframe'));
  }
});

test('4. Day locking enforces central supervisor settings and ignores student.currentDay', () => {
  // Default (0 open days) keeps all 10 days locked even if student.currentDay is 10
  assert.equal(isSpellingDayUnlocked({ day: 1 }), false);
  assert.equal(isSpellingDayUnlocked({ day: 10 }), false);

  const defaultLockedHtml = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('ocean', 10),
      onSelectDay: noopAsync,
      onClose: () => undefined,
    })
  );
  assert.ok(defaultLockedHtml.includes('data-spelling-locked-state="true"'));
  assert.ok(defaultLockedHtml.includes('data-spelling-day="1" data-day-locked="true" disabled=""'));

  const settingsDay3 = {
    openedDays: [1, 2, 3],
    updatedAt: '2026-12-15T00:00:00Z',
    updatedByName: 'أ. رقية أحمد',
  };

  assert.equal(isSpellingDayUnlocked({ day: 1, academySettings: settingsDay3, academySettingsLoaded: true }), true);
  assert.equal(isSpellingDayUnlocked({ day: 3, academySettings: settingsDay3, academySettingsLoaded: true }), true);
  assert.equal(isSpellingDayUnlocked({ day: 4, academySettings: settingsDay3, academySettingsLoaded: true }), false);
  assert.equal(isSpellingDayUnlocked({ day: 10, academySettings: settingsDay3, academySettingsLoaded: true }), false);
  assert.equal(isSpellingDayUnlocked({ day: 2, academySettings: { openedDays: [1, 3], updatedAt: null, updatedByName: null }, academySettingsLoaded: true }), false);
  assert.equal(isSpellingDayUnlocked({ day: 3, academySettings: { openedDays: [1, 3], updatedAt: null, updatedByName: null }, academySettingsLoaded: true }), true);

  const html = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('ocean', 3),
      academySettings: settingsDay3,
      academySettingsLoaded: true,
      onSelectDay: noopAsync,
      onClose: () => undefined,
    })
  );

  // Days 1..3 unlocked, Days 4..10 locked & disabled
  assert.ok(html.includes('data-spelling-day="1" data-day-locked="false"'));
  assert.ok(html.includes('data-spelling-day="3" data-day-locked="false"'));
  assert.ok(html.includes('data-spelling-day="4" data-day-locked="true" disabled=""'));
  assert.ok(html.includes('data-spelling-day="10" data-day-locked="true" disabled=""'));
});

test('5. Google Drive Preview conversion and synthetic Preview URL rendering work without private videos', () => {
  const fromView = resolveGoogleDriveVideoUrls(
    'https://drive.google.com/file/d/DEMO_PUBLIC_TEST_ID_123/view?usp=sharing'
  );
  assert.equal(
    fromView.previewUrl,
    'https://drive.google.com/file/d/DEMO_PUBLIC_TEST_ID_123/preview'
  );

  const fromIdQuery = resolveGoogleDriveVideoUrls(
    'https://drive.google.com/open?id=DEMO_QUERY_ID_456'
  );
  assert.equal(
    fromIdQuery.previewUrl,
    'https://drive.google.com/file/d/DEMO_QUERY_ID_456/preview'
  );

  const emptyUrls = resolveGoogleDriveVideoUrls('');
  assert.equal(emptyUrls.previewUrl, '');
  assert.equal(emptyUrls.externalUrl, '');

  const htmlWithPreview = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('fun', 1),
      academySettings: {
        openedDays: [1],
        updatedAt: null,
        updatedByName: null,
      },
      academySettingsLoaded: true,
      lessonOverrides: {
        1: {
          googleDriveVideoUrl:
            'https://drive.google.com/file/d/DEMO_PUBLIC_TEST_ID_123/view',
        },
      },
      onSelectDay: noopAsync,
      onClose: () => undefined,
    })
  );

  // Security contract: SpellingLessonView never embeds client-supplied lessonOverrides synchronously on SSR;
  // video URLs are fetched strictly from apiClientService.getSpellingVideoUrl on activeDay inside useEffect.
  assert.ok(!htmlWithPreview.includes('DEMO_PUBLIC_TEST_ID_123'));
  assert.ok(!htmlWithPreview.includes('<iframe'));
  assert.ok(htmlWithPreview.includes('data-spelling-day="1" data-day-locked="false"'));

  const spellingViewSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/SpellingLessonView.tsx'),
    'utf8'
  );
  assert.ok(spellingViewSrc.includes('apiClientService'));
  assert.ok(spellingViewSrc.includes('.getSpellingVideoUrl(activeDay)'));
  assert.ok(spellingViewSrc.includes('resolveGoogleDriveVideoUrls(secureVideoUrl)'));
  assert.ok(spellingViewSrc.includes('src={previewUrl}'));
  assert.ok(spellingViewSrc.includes('data-spelling-external-link="true"'));
  assert.ok(spellingViewSrc.includes('فتح الفيديو في نافذة مستقلة'));
  assert.ok(spellingViewSrc.includes('عد إلى هذه الصفحة'));
});
