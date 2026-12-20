import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DailyTasksModal } from '../src/components/DailyTasksModal.tsx';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import { SpellingLessonView } from '../src/components/SpellingLessonView.tsx';
import { NoorKubraLessonView } from '../src/components/NoorKubraLessonView.tsx';
import type { BuildingId, ClassroomId, StudentRecord } from '../src/types/academy.ts';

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
    id: '3001',
    name: 'طالبة اختبار',
    classroomId,
    stars: 0,
    badges: [],
    currentDay,
    avatar: {
      gender: 'girl',
      outfitColor: '#DB2777',
      hairColor: '#3B2820',
      headwearColor: '#FDE68A',
      backpackColor: '#2563EB',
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

const openSettings = {
  openedDays: [1, 2, 3],
  updatedAt: '2026-12-20T00:00:00.000Z',
  updatedByName: 'الإدارة',
};

test('DailyTasksModal in Fun routes spelling to onOpenSpelling and Noor to reading_house', () => {
  const teleportCalls: BuildingId[] = [];
  let spellingOpenCount = 0;
  let closeCount = 0;

  const tree = DailyTasksModal({
    student: makeStudent('fun', 1),
    academySettings: openSettings,
    academySettingsLoaded: true,
    academySettingsError: null,
    onSelectDay: () => undefined,
    onTeleportToBuilding: (bId) => {
      teleportCalls.push(bId);
    },
    onOpenSpelling: () => {
      spellingOpenCount++;
    },
    onClose: () => {
      closeCount++;
    },
  });

  const elements = collectElements(tree as React.ReactNode);
  const spellingBtn = elements.find(
    (el) => (el.props as Record<string, unknown>)['data-daily-subject-button'] === 'spelling'
  );
  const noorBtn = elements.find(
    (el) => (el.props as Record<string, unknown>)['data-daily-subject-button'] === 'noor'
  );

  assert.ok(spellingBtn, 'DailyTasksModal must render spelling subject button');
  assert.ok(noorBtn, 'DailyTasksModal must render noor subject button');

  // Press Spelling
  (spellingBtn.props as { onClick: () => void }).onClick();
  assert.equal(spellingOpenCount, 1, 'Spelling button must open SpellingLessonView via onOpenSpelling');
  assert.deepEqual(teleportCalls, [], 'Spelling button must NOT teleport to reading_house');
  assert.equal(closeCount, 1);

  // Press Noor Al-Bayan
  (noorBtn.props as { onClick: () => void }).onClick();
  assert.deepEqual(teleportCalls, ['reading_house'], 'Noor Al-Bayan button must still teleport to reading_house');
  assert.equal(spellingOpenCount, 1, 'Noor Al-Bayan button must NOT trigger onOpenSpelling');
  assert.equal(closeCount, 2);

  // Verify label inside Fun DailyTasksModal uses clear Spelling label
  const html = renderToStaticMarkup(
    React.createElement(DailyTasksModal, {
      student: makeStudent('fun', 1),
      academySettings: openSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onSelectDay: () => undefined,
      onTeleportToBuilding: () => undefined,
      onOpenSpelling: () => undefined,
      onClose: () => undefined,
    })
  );
  assert.ok(html.includes('افتح درس التهجي'));
  assert.ok(html.includes('انتقل إلى بيت القراءة'));
});

test('DailyTasksModal without onOpenSpelling preserves existing behavior for other classrooms', () => {
  const teleportCalls: BuildingId[] = [];
  const tree = DailyTasksModal({
    student: makeStudent('train', 1),
    academySettings: openSettings,
    academySettingsLoaded: true,
    academySettingsError: null,
    onSelectDay: () => undefined,
    onTeleportToBuilding: (bId) => {
      teleportCalls.push(bId);
    },
    onClose: () => undefined,
  });

  const elements = collectElements(tree as React.ReactNode);
  const spellingBtn = elements.find(
    (el) => (el.props as Record<string, unknown>)['data-daily-subject-button'] === 'spelling'
  );
  assert.ok(spellingBtn);
  (spellingBtn.props as { onClick: () => void }).onClick();
  assert.deepEqual(teleportCalls, ['reading_house']);
});

test('Fun ClassroomHomeView renders both Spelling and Noor buttons cleanly and views render distinct titles', () => {
  const homeHtml = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: makeStudent('fun', 1),
      academySettings: openSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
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

  const spellingHtml = renderToStaticMarkup(
    React.createElement(SpellingLessonView, {
      student: makeStudent('fun', 1),
      initialDay: 1,
      academySettings: openSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onClose: () => undefined,
    })
  );
  assert.ok(spellingHtml.includes('مادة التهجي'));
  assert.equal(spellingHtml.includes('نور البيان'), false);

  const noorHtml = renderToStaticMarkup(
    React.createElement(NoorKubraLessonView, {
      student: makeStudent('fun', 1),
      initialDay: 1,
      academySettings: openSettings,
      academySettingsLoaded: true,
      academySettingsError: null,
      onClose: () => undefined,
    })
  );
  assert.ok(noorHtml.includes('نور البيان'));
});
