import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  ClassroomId,
  DailyTasksMap,
  SpellingAccessSettings,
  StudentRecord,
} from '../src/types/academy.ts';
import type { AcademyAccessSettings } from '../src/services/academySettingsService.ts';
import {
  getAcademyDayAccessMode,
  getOpenAcademyDays,
  isAcademyDayAccessAllowed,
} from '../src/components/AcademyDayGate.tsx';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { SpellingLessonView, isSpellingDayUnlocked } from '../src/components/SpellingLessonView.tsx';
import { HoneyEnglishLessonView } from '../src/components/HoneyEnglishLessonView.tsx';
import { OceanEnglishLessonView } from '../src/components/OceanEnglishLessonView.tsx';
import { YoungLearnersMathLessonView } from '../src/components/YoungLearnersMathLessonView.tsx';
import { KG3MathLessonView } from '../src/components/KG3MathLessonView.tsx';
import { BuildingActivityModal } from '../src/components/BuildingActivityModal.tsx';
import { YoungLearnersNoorDay1LessonView } from '../src/components/YoungLearnersNoorDay1LessonView.tsx';
import { DailyTasksModal } from '../src/components/DailyTasksModal.tsx';

function makeEmptyDays(): Record<number, DailyTasksMap> {
  const days: Record<number, DailyTasksMap> = {};
  for (let d = 1; d <= 10; d += 1) {
    days[d] = {
      english: { status: 'not_started' },
      noor: { status: 'not_started' },
      quran: { status: 'not_started' },
      math: { status: 'not_started' },
      spelling: { status: 'not_started' },
    };
  }
  return days;
}

function makeStudent(classroomId: ClassroomId, currentDay = 1): StudentRecord {
  const days = makeEmptyDays();
  days[1].noor = {
    status: 'teacher_approved',
    teacherNote: 'أحسنت يا بطل',
    reviewedAt: '2026-04-01T10:00:00.000Z',
    spellingEvaluation: 'mastered',
    awardedTier: 2,
  };
  days[2].spelling = {
    status: 'pending_review',
    teacherNote: 'تقييم محفوظ لليوم الثاني',
    reviewedAt: '2026-04-02T10:00:00.000Z',
    spellingEvaluation: 're_record',
    recording: {
      bucket: 'recordings',
      mimeType: 'audio/webm',
      sizeBytes: 12000,
      durationSec: 6,
      sha256: 'abc123',
      uploadedAt: '2026-04-02T09:00:00.000Z',
      hasRecording: true,
    },
  };
  return {
    id: `student_${classroomId}_test`,
    name: `طالب ${classroomId}`,
    classroomId,
    currentDay,
    stars: 17,
    badges: ['وسام النجم الأول'],
    avatar: {
      gender: 'boy',
      hairColor: '#27272A',
      outfitColor: '#2563EB',
      backpackColor: '#F97316',
      headwearColor: '#F59E0B',
    },
    days,
  };
}

function makeAcademySettings(openedDays: number[]): AcademyAccessSettings {
  return {
    openedDays,
    updatedAt: '2026-04-01T00:00:00.000Z',
    updatedByName: 'supervisor_test',
  };
}

const LEGACY_ALL_OPEN_SPELLING: SpellingAccessSettings = {
  openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  maxOpenDay: 10,
  updatedAt: '2026-01-01T00:00:00.000Z',
  updatedByName: 'legacy',
};

const noop = () => undefined;
const noopAsync = async () => {
  throw new Error('should not submit during SSR render');
};

test('AcademyDayGate helpers fail closed and respect exact openedDays gaps', () => {
  assert.equal(getAcademyDayAccessMode({ academySettingsLoaded: false }), 'loading');
  assert.equal(
    isAcademyDayAccessAllowed(1, {
      academySettingsLoaded: false,
      academySettings: makeAcademySettings([1, 2, 3]),
    }),
    false
  );
  assert.deepEqual(
    getOpenAcademyDays({
      academySettingsLoaded: false,
      academySettings: makeAcademySettings([1, 2, 3]),
    }),
    []
  );

  assert.equal(
    getAcademyDayAccessMode({
      academySettingsLoaded: true,
      academySettingsError: 'network down',
    }),
    'error'
  );
  assert.equal(
    isAcademyDayAccessAllowed(1, {
      academySettingsLoaded: true,
      academySettingsError: 'network down',
      academySettings: makeAcademySettings([1, 2, 3]),
    }),
    false
  );

  // Missing settings fail closed
  assert.equal(isAcademyDayAccessAllowed(1, { academySettingsLoaded: true }), false);
  assert.deepEqual(getOpenAcademyDays({ academySettingsLoaded: true }), []);

  // Empty openedDays fails closed
  assert.equal(
    isAcademyDayAccessAllowed(1, {
      academySettingsLoaded: true,
      academySettings: makeAcademySettings([]),
    }),
    false
  );

  // Exact gaps [1, 3] keep 2 locked
  const gapped = {
    academySettingsLoaded: true,
    academySettings: makeAcademySettings([3, 1]),
  };
  assert.deepEqual(getOpenAcademyDays(gapped), [1, 3]);
  assert.equal(isAcademyDayAccessAllowed(1, gapped), true);
  assert.equal(isAcademyDayAccessAllowed(2, gapped), false);
  assert.equal(isAcademyDayAccessAllowed(3, gapped), true);
  assert.equal(isAcademyDayAccessAllowed(4, gapped), false);

  // Supervisor preview unlocks days 1..10
  assert.equal(
    isAcademyDayAccessAllowed(2, {
      academySettingsLoaded: false,
      academySettingsError: 'offline',
      isSupervisorPreview: true,
    }),
    true
  );
});

test('isSpellingDayUnlocked ignores legacy spellingSettings.maxOpenDay', () => {
  assert.equal(
    isSpellingDayUnlocked({
      day: 2,
      academySettings: makeAcademySettings([1, 3]),
      academySettingsLoaded: true,
      spellingSettings: LEGACY_ALL_OPEN_SPELLING,
    }),
    false
  );
  assert.equal(
    isSpellingDayUnlocked({
      day: 1,
      academySettings: makeAcademySettings([]),
      academySettingsLoaded: true,
      spellingSettings: LEGACY_ALL_OPEN_SPELLING,
    }),
    false
  );
  assert.equal(
    isSpellingDayUnlocked({
      day: 3,
      academySettings: makeAcademySettings([1, 3]),
      academySettingsLoaded: true,
      spellingSettings: { ...LEGACY_ALL_OPEN_SPELLING, openedDays: [], maxOpenDay: 0 },
    }),
    true
  );
  assert.equal(
    isSpellingDayUnlocked({
      day: 1,
      academySettings: makeAcademySettings([1]),
      academySettingsLoaded: false,
    }),
    false
  );
});

test('ClassroomHomeView locks all 5 subjects & closed days across all 4 classrooms', () => {
  const classrooms: ClassroomId[] = ['honey', 'ocean', 'fun', 'train'];

  for (const cls of classrooms) {
    // 1. All closed (even with legacy maxOpenDay = 10 passed!)
    const closedHtml = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(cls, 2),
        academySettings: makeAcademySettings([]),
        academySettingsLoaded: true,
        spellingSettings: LEGACY_ALL_OPEN_SPELLING,
        onUpdateAvatar: noop,
        onSelectDay: noop,
        onSubmitAutoTask: noopAsync,
        onSubmitManualTask: noopAsync,
        onUploadRecording: noopAsync,
        onLogout: noop,
      })
    );
    assert.match(closedHtml, /data-academy-settings-status="all_closed"/);
    for (const subj of ['english', 'noor', 'quran', 'math', 'spelling']) {
      assert.match(
        closedHtml,
        new RegExp(`data-subject-button="${subj}"[^>]*data-subject-locked="true"`)
      );
    }
    for (let d = 1; d <= 10; d += 1) {
      assert.match(
        closedHtml,
        new RegExp(`data-home-day="${d}"[^>]*data-day-locked="true"`)
      );
    }
    // Student stars & badges remain preserved
    assert.match(closedHtml, /١٧/);
    assert.match(closedHtml, /وسام النجم الأول/);

    // 2. Gap [1, 3]: Day 2 strictly locked, Days 1 & 3 unlocked, subject cards open on Day 3
    const gappedHtml = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(cls, 2),
        academySettings: makeAcademySettings([1, 3]),
        academySettingsLoaded: true,
        spellingSettings: LEGACY_ALL_OPEN_SPELLING,
        onUpdateAvatar: noop,
        onSelectDay: noop,
        onSubmitAutoTask: noopAsync,
        onSubmitManualTask: noopAsync,
        onUploadRecording: noopAsync,
        onLogout: noop,
      })
    );
    assert.match(gappedHtml, /data-home-day="1"[^>]*data-day-locked="false"/);
    assert.match(gappedHtml, /data-home-day="2"[^>]*data-day-locked="true"/);
    assert.match(gappedHtml, /data-home-day="3"[^>]*data-day-locked="false"/);
    assert.match(gappedHtml, /data-home-day="4"[^>]*data-day-locked="true"/);
    assert.match(gappedHtml, /الأيام المفتوحة: ١، ٣/);
    assert.doesNotMatch(gappedHtml, /متاح حتى اليوم/);

    // 3. Loading state fails closed
    const loadingHtml = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(cls, 1),
        academySettings: makeAcademySettings([1, 2, 3]),
        academySettingsLoaded: false,
        onUpdateAvatar: noop,
        onSelectDay: noop,
        onSubmitAutoTask: noopAsync,
        onSubmitManualTask: noopAsync,
        onUploadRecording: noopAsync,
        onLogout: noop,
      })
    );
    assert.match(loadingHtml, /data-academy-settings-status="loading"/);
    assert.match(loadingHtml, /data-subject-button="spelling"[^>]*data-subject-locked="true"/);

    // 4. Error state fails closed with retry button
    const errorHtml = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(cls, 1),
        academySettings: makeAcademySettings([1, 2, 3]),
        academySettingsLoaded: true,
        academySettingsError: 'تعذر الاتصال بالسحابة',
        onRetryAcademySettings: noop,
        onUpdateAvatar: noop,
        onSelectDay: noop,
        onSubmitAutoTask: noopAsync,
        onSubmitManualTask: noopAsync,
        onUploadRecording: noopAsync,
        onLogout: noop,
      })
    );
    assert.match(errorHtml, /data-academy-settings-status="error"/);
    assert.match(errorHtml, /data-academy-settings-retry="true"/);
    assert.match(errorHtml, /data-subject-button="english"[^>]*data-subject-locked="true"/);
  }
});

test('All subject lesson views lock closed days, respect gaps [1, 3], fail closed on loading/error, and allow preview', () => {
  const gappedSettings = makeAcademySettings([1, 3]);
  const emptySettings = makeAcademySettings([]);

  // HoneyEnglishLessonView
  const honeyLocked = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: makeStudent('honey', 2),
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      onSelectDay: noop,
      onSubmitAutoTask: noopAsync,
      onClose: noop,
    })
  );
  assert.match(honeyLocked, /data-academy-gate-state="locked"/);
  assert.match(honeyLocked, /data-day-locked="true"/);

  const honeyOpen = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: makeStudent('honey', 3),
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      onSelectDay: noop,
      onSubmitAutoTask: noopAsync,
      onClose: noop,
    })
  );
  assert.doesNotMatch(honeyOpen, /data-academy-gate-state="locked"/);

  // OceanEnglishLessonView (no highestUnlockedDay bypass; falls back to open Day 3 on [1,3], locks Day 2 strictly)
  const oceanGapped = renderToStaticMarkup(
    React.createElement(OceanEnglishLessonView, {
      student: makeStudent('ocean', 2),
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      onSelectDay: noop,
      onSubmitAutoTask: noopAsync,
      onClose: noop,
    })
  );
  assert.match(oceanGapped, /data-day-locked="false" data-testid="ocean-day-btn-1"/);
  assert.match(oceanGapped, /data-day-locked="true" data-testid="ocean-day-btn-2"/);
  assert.match(oceanGapped, /data-day-locked="false" data-testid="ocean-day-btn-3"/);
  assert.match(oceanGapped, /data-day-locked="true" data-testid="ocean-day-btn-4"/);
  assert.doesNotMatch(oceanGapped, /اليوم ٢:/);

  const oceanAllClosed = renderToStaticMarkup(
    React.createElement(OceanEnglishLessonView, {
      student: makeStudent('ocean', 2),
      academySettings: emptySettings,
      academySettingsLoaded: true,
      onSelectDay: noop,
      onSubmitAutoTask: noopAsync,
      onClose: noop,
    })
  );
  assert.match(oceanAllClosed, /data-academy-gate-state="locked"/);

  const oceanLoading = renderToStaticMarkup(
    React.createElement(OceanEnglishLessonView, {
      student: makeStudent('ocean', 1),
      academySettings: gappedSettings,
      academySettingsLoaded: false,
      onSelectDay: noop,
      onSubmitAutoTask: noopAsync,
      onClose: noop,
    })
  );
  assert.match(oceanLoading, /data-academy-gate-state="loading"/);

  // YoungLearnersMathLessonView (Honey & Ocean)
  const youngMathLocked = renderToStaticMarkup(
    React.createElement(YoungLearnersMathLessonView, {
      student: makeStudent('honey', 2),
      dayIndex: 2,
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      onSelectDay: noop,
      onClose: noop,
    })
  );
  assert.match(youngMathLocked, /data-academy-gate-state="locked"/);
  assert.match(youngMathLocked, /data-math-day="2"[^>]*data-day-locked="true"/);
  assert.match(youngMathLocked, /data-math-day="1"[^>]*data-day-locked="false"/);
  assert.match(youngMathLocked, /data-math-day="3"[^>]*data-day-locked="false"/);

  const youngMathOpen = renderToStaticMarkup(
    React.createElement(YoungLearnersMathLessonView, {
      student: makeStudent('ocean', 3),
      dayIndex: 3,
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      onSelectDay: noop,
      onClose: noop,
    })
  );
  assert.doesNotMatch(youngMathOpen, /data-academy-gate-state="locked"/);

  // KG3MathLessonView (Fun & Train)
  const kg3MathLocked = renderToStaticMarkup(
    React.createElement(KG3MathLessonView, {
      student: makeStudent('fun', 2),
      classroomId: 'fun',
      dayIndex: 2,
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      onSelectDay: noop,
      onClose: noop,
    })
  );
  assert.match(kg3MathLocked, /data-academy-gate-state="locked"/);
  assert.match(kg3MathLocked, /data-kg3-math-day="2"[^>]*data-day-locked="true"/);
  assert.match(kg3MathLocked, /data-kg3-math-day="3"[^>]*data-day-locked="false"/);

  const kg3MathError = renderToStaticMarkup(
    React.createElement(KG3MathLessonView, {
      student: makeStudent('train', 1),
      classroomId: 'train',
      dayIndex: 1,
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      academySettingsError: 'offline',
      onRetryAcademySettings: noop,
      onSelectDay: noop,
      onClose: noop,
    })
  );
  assert.match(kg3MathError, /data-academy-gate-state="error"/);
  assert.match(kg3MathError, /data-academy-settings-retry="true"/);

  // SpellingLessonView (legacy spellingSettings ignored! Falls back to open Day 3 on [1,3], locks Day 2 strictly)
  const spellingGapped = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('honey', 2),
      initialDay: 2,
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      spellingSettings: LEGACY_ALL_OPEN_SPELLING,
      onClose: noop,
    })
  );
  assert.match(spellingGapped, /data-spelling-day="1" data-day-locked="false"/);
  assert.match(spellingGapped, /data-spelling-day="2" data-day-locked="true"/);
  assert.match(spellingGapped, /data-spelling-day="3" data-day-locked="false"/);
  assert.match(spellingGapped, /data-spelling-day="4" data-day-locked="true"/);
  assert.doesNotMatch(spellingGapped, /درس التهجي — اليوم ٢/);

  const spellingAllClosed = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('honey', 2),
      initialDay: 2,
      academySettings: emptySettings,
      academySettingsLoaded: true,
      spellingSettings: LEGACY_ALL_OPEN_SPELLING,
      onClose: noop,
    })
  );
  assert.match(spellingAllClosed, /data-spelling-locked-state="true"/);

  const spellingLoading = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('honey', 1),
      initialDay: 1,
      academySettings: gappedSettings,
      academySettingsLoaded: false,
      onClose: noop,
    })
  );
  assert.match(spellingLoading, /data-academy-gate-state="loading"/);

  // YoungLearnersNoorDay1LessonView (hardcoded Day 1)
  const noorDay1Locked = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorDay1LessonView, {
      student: makeStudent('honey', 1),
      academySettings: emptySettings,
      academySettingsLoaded: true,
      onClose: noop,
    })
  );
  assert.match(noorDay1Locked, /data-academy-gate-state="locked"/);

  const noorDay1Open = renderToStaticMarkup(
    React.createElement(YoungLearnersNoorDay1LessonView, {
      student: makeStudent('ocean', 1),
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      onClose: noop,
    })
  );
  assert.doesNotMatch(noorDay1Open, /data-academy-gate-state="locked"/);

  // BuildingActivityModal: Quran / Noor / Languages / Numbers locked when closed; heroes_arena stays viewable
  for (const bId of ['dome_of_light', 'reading_house', 'languages_tower', 'numbers_city'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(BuildingActivityModal, {
        buildingId: bId,
        student: makeStudent('fun', 2),
        academySettings: gappedSettings,
        academySettingsLoaded: true,
        onUpdateAvatar: noop,
        onSubmitAutoTask: noopAsync,
        onSubmitManualTask: noopAsync,
        onUploadRecording: noopAsync,
        onTeleportToDistrict: noop,
        onTeleportToBuilding: noop,
        onSelectDay: noop,
        onClose: noop,
      })
    );
    assert.match(html, /data-academy-gate-state="locked"/, `Expected ${bId} to be locked on closed Day 2`);
  }

  const heroesHtml = renderToStaticMarkup(
    React.createElement(BuildingActivityModal, {
      buildingId: 'heroes_arena',
      student: makeStudent('fun', 2),
      academySettings: emptySettings,
      academySettingsLoaded: true,
      onUpdateAvatar: noop,
      onSubmitAutoTask: noopAsync,
      onSubmitManualTask: noopAsync,
      onUploadRecording: noopAsync,
      onTeleportToDistrict: noop,
      onTeleportToBuilding: noop,
      onSelectDay: noop,
      onClose: noop,
    })
  );
  assert.doesNotMatch(heroesHtml, /data-academy-gate-state="locked"/);
  assert.match(heroesHtml, /وسام النجم الأول/);

  const castleHtml = renderToStaticMarkup(
    React.createElement(BuildingActivityModal, {
      buildingId: 'castle',
      student: makeStudent('fun', 2),
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      onUpdateAvatar: noop,
      onSubmitAutoTask: noopAsync,
      onSubmitManualTask: noopAsync,
      onUploadRecording: noopAsync,
      onTeleportToDistrict: noop,
      onTeleportToBuilding: noop,
      onSelectDay: noop,
      onClose: noop,
    })
  );
  assert.match(castleHtml, /data-castle-day="1"[^>]*data-day-locked="false"/);
  assert.match(castleHtml, /data-castle-day="2"[^>]*data-day-locked="true"/);
  assert.match(castleHtml, /data-castle-day="3"[^>]*data-day-locked="false"/);

  // DailyTasksModal keeps closed day locked while showing teacher note read-only
  const dailyModalLocked = renderToStaticMarkup(
    React.createElement(DailyTasksModal, {
      student: makeStudent('honey', 2),
      academySettings: gappedSettings,
      academySettingsLoaded: true,
      onSelectDay: noop,
      onTeleportToBuilding: noop,
      onClose: noop,
    })
  );
  assert.match(dailyModalLocked, /data-academy-gate-state="locked"/);
  assert.match(dailyModalLocked, /data-day-locked="true"[^>]*>[\s\S]*?اليوم ٢/);
  assert.match(dailyModalLocked, /disabled="" aria-disabled="true"[^>]*>[\s\S]*?مغلق حاليًا/);

  // Supervisor preview bypasses closed days
  const previewHtml = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: makeStudent('honey', 2),
      academySettings: emptySettings,
      academySettingsLoaded: false,
      isSupervisorPreview: true,
      onSelectDay: noop,
      onSubmitAutoTask: noopAsync,
      onClose: noop,
    })
  );
  assert.doesNotMatch(previewHtml, /data-academy-gate-state="locked"/);
  assert.doesNotMatch(previewHtml, /data-academy-gate-state="loading"/);
});

test('Static hygiene: no operational legacy unlock refs in student views & teacher review remains ungated', () => {
  const root = process.cwd();
  const studentFiles = [
    'src/App.tsx',
    'src/components/AcademyDayGate.tsx',
    'src/components/ClassroomHomeView.tsx',
    'src/components/SpellingLessonView.tsx',
    'src/components/HoneyEnglishLessonView.tsx',
    'src/components/OceanEnglishLessonView.tsx',
    'src/components/YoungLearnersMathLessonView.tsx',
    'src/components/KG3MathLessonView.tsx',
    'src/components/BuildingActivityModal.tsx',
    'src/components/DailyTasksModal.tsx',
    'src/components/YoungLearnersNoorDay1LessonView.tsx',
  ];

  for (const relPath of studentFiles) {
    const content = fs.readFileSync(path.join(root, relPath), 'utf8');
    const codeOnly = content
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(
      codeOnly,
      /\.maxOpenDay\b|highestUnlockedDay|spellingSettingsService|isSpellingDayOpen/,
      `Unexpected operational legacy unlock reference in ${relPath}`
    );
  }

  for (const backendFile of [
    'netlify/functions/tasks-review.ts',
    'netlify/functions/recordings-signed-url.ts',
  ]) {
    const content = fs.readFileSync(path.join(root, backendFile), 'utf8');
    assert.doesNotMatch(
      content,
      /assertAcademyDayOpen|academySettings\/academy/,
      `Expected ${backendFile} to remain ungated`
    );
  }
});
