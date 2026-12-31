import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CaseDragMatchExercise, groupCaseMatchPairs } from '../src/components/CaseDragMatchExercise.tsx';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import {
  OCEAN_WORD_IMAGE_MAP,
  OceanEnglishLessonView,
  getOceanWordImageUrl,
} from '../src/components/OceanEnglishLessonView.tsx';
import { OCEAN_KG2_ENGLISH_ITEMS } from '../src/data/englishCurriculum.ts';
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
    name: `طالب ${classroomId}`,
    classroomId,
    avatar: {
      gender: 'girl',
      outfitColor: '#0369A1',
      hairColor: '#27272A',
      headwearColor: '#0D9488',
      backpackColor: '#0EA5E9',
    },
    stars: 8,
    badges: [],
    currentDay,
    days,
  };
}

const noopAsync = async () => undefined;
const noopAuto = async () => ({
  approved: true,
  status: 'auto_approved' as const,
  score: 100,
  starsAwarded: 2,
  totalStars: 10,
  badges: ['نجم الإنجليزية'],
  feedback: 'عمل رائع!',
});
const noopManual = async () => ({
  submitted: true,
  status: 'pending_review' as const,
  starsAwarded: 1,
  totalStars: 9,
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
  submissionId: 'sub_ocean_1',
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

test('1. All 19 Ocean English words resolve to existing local SVG files with zero external URLs', () => {
  assert.equal(OCEAN_KG2_ENGLISH_ITEMS.length, 19);
  assert.equal(Object.keys(OCEAN_WORD_IMAGE_MAP).length, 19);

  for (const item of OCEAN_KG2_ENGLISH_ITEMS) {
    const imgUrl = getOceanWordImageUrl(item.word, item.imageUrl);
    assert.ok(imgUrl.startsWith('/assets/english/'), `Unexpected path for ${item.word}: ${imgUrl}`);
    assert.ok(!imgUrl.includes('http://') && !imgUrl.includes('https://'));
    assert.ok(imgUrl.endsWith('.svg'));

    const diskPath = path.resolve(process.cwd(), 'public', imgUrl.replace(/^\//, ''));
    assert.ok(fs.existsSync(diskPath), `Missing SVG file on disk for ${item.word}: ${diskPath}`);
    const svgContent = fs.readFileSync(diskPath, 'utf8');
    assert.ok(svgContent.includes('<svg') && svgContent.includes('</svg>'));
  }
});

test('2. Ocean Days 1-8 render exact paired/single letters, Capital+Small, all approved words, and separated Name/Phonics/Word audio buttons', () => {
  const expectedDays: Array<{
    day: number;
    letters: string[];
    words: string[];
  }> = [
    { day: 1, letters: ['A', 'B'], words: ['Apple', 'Ant', 'Back', 'Bag'] },
    { day: 2, letters: ['C', 'D'], words: ['Cat', 'Car', 'Dog', 'Dad'] },
    { day: 3, letters: ['E', 'F'], words: ['Egg', 'Fish'] },
    { day: 4, letters: ['G', 'H'], words: ['Goat', 'Hat'] },
    { day: 5, letters: ['I', 'J'], words: ['Ice', 'Jellyfish'] },
    { day: 6, letters: ['K', 'L'], words: ['King', 'Lap'] },
    { day: 7, letters: ['M', 'N'], words: ['Man', 'Nose'] },
    { day: 8, letters: ['O'], words: ['Orange'] },
  ];

  const forbiddenLegacyWords = [
    'Ball',
    'Banana',
    'Duck',
    'Ear',
    'Elephant',
    'Fan',
    'Giraffe',
    'Horse',
    'House',
    'Igloo',
    'Joy',
    'Juice',
  ];

  for (const spec of expectedDays) {
    const html = renderToStaticMarkup(
      React.createElement(OceanEnglishLessonView, {
        student: makeStudent('ocean', spec.day),
        onSelectDay: noopAsync,
        onSubmitAutoTask: noopAuto,
        onClose: () => undefined,
      })
    );

    assert.ok(html.includes('data-testid="ocean-english-lesson-view"'));
    assert.ok(html.includes('data-testid="ocean-slide-progress-label"'));
    assert.ok(html.includes('data-testid="btn-ocean-prev-slide"'));
    assert.ok(html.includes('data-testid="btn-ocean-next-slide"'));

    for (const letter of spec.letters) {
      const lower = letter.toLowerCase();
      assert.ok(html.includes(`data-testid="ocean-letter-group-${letter}"`));
      assert.ok(html.includes(`data-testid="ocean-letter-pair-${letter}"`));
      assert.ok(html.includes(`>${letter}<`) && html.includes(`>${lower}<`));
      assert.ok(html.includes(`data-testid="btn-letter-name-${letter}"`));
      assert.ok(html.includes(`data-audio-key="ocean_kg2_letter_${lower}_name"`));
      assert.ok(html.includes(`data-testid="btn-letter-phonics-${letter}"`));
      assert.ok(html.includes(`data-audio-key="ocean_kg2_letter_${lower}"`));
    }

    for (const word of spec.words) {
      const slug = word.toLowerCase();
      assert.ok(html.includes(`data-testid="ocean-word-card-${slug}"`));
      assert.ok(html.includes(`>${word}<`));
      assert.ok(html.includes(`data-testid="btn-word-audio-${slug}"`));
      assert.ok(html.includes(`data-audio-key="ocean_kg2_word_${slug}"`));
      assert.ok(html.includes(`src="${getOceanWordImageUrl(word)}"`));
    }

    assert.ok(html.includes('data-audio-available="true"'));
    assert.ok(!html.includes('data-audio-available="false"'));

    for (const bad of forbiddenLegacyWords) {
      assert.ok(!html.includes(bad), `Day ${spec.day} leaked forbidden word ${bad}`);
    }
  }
});

test('3. Ocean Review Days 9 (A-G) and 10 (A-O) render cumulative scope, review audio button, and zero legacy words', () => {
  const day9Html = renderToStaticMarkup(
    React.createElement(OceanEnglishLessonView, {
      student: makeStudent('ocean', 9),
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onClose: () => undefined,
    })
  );
  assert.ok(day9Html.includes('data-testid="btn-ocean-review-phrase"'));
  assert.ok(day9Html.includes('data-audio-key="ocean_kg2_lets_review"'));
  for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) {
    assert.ok(day9Html.includes(`data-testid="ocean-letter-group-${letter}"`));
  }
  for (const excluded of ['H', 'I', 'J', 'K', 'L', 'M', 'N', 'O']) {
    assert.ok(!day9Html.includes(`data-testid="ocean-letter-group-${excluded}"`));
  }
  for (const word of ['Apple', 'Ant', 'Back', 'Bag', 'Cat', 'Car', 'Dog', 'Dad', 'Egg', 'Fish', 'Goat']) {
    assert.ok(day9Html.includes(`>${word}<`));
  }

  const day10Html = renderToStaticMarkup(
    React.createElement(OceanEnglishLessonView, {
      student: makeStudent('ocean', 10),
      isSupervisorPreview: true,
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onClose: () => undefined,
    })
  );
  assert.ok(day10Html.includes('data-testid="ocean-supervisor-preview-badge"'));
  assert.ok(day10Html.includes('data-testid="btn-ocean-review-phrase"'));
  for (const item of OCEAN_KG2_ENGLISH_ITEMS) {
    assert.ok(day10Html.includes(`data-testid="ocean-letter-group-${item.letter}"`));
    assert.ok(day10Html.includes(`>${item.word}<`), `Day 10 missing ${item.word}`);
  }
});

test('4. Ocean CaseDragMatchExercise theme and OceanEnglishLessonView code constraints pass cleanly', () => {
  const dragHtml = renderToStaticMarkup(
    React.createElement(CaseDragMatchExercise, {
      theme: 'ocean',
      pairs: [
        { uppercase: 'A', lowercase: 'a' },
        { uppercase: 'B', lowercase: 'b' },
      ],
      matchedPairs: {},
      onMatchSuccess: () => undefined,
      onResetMatches: () => undefined,
    })
  );
  assert.ok(dragHtml.includes('#0C4A6E'));
  assert.ok(dragHtml.includes('border-sky-200'));

  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/OceanEnglishLessonView.tsx'),
    'utf8'
  );
  assert.ok(source.includes("mode: 'replace'"));
  assert.ok(source.includes("mode: 'ocean_kg2_v1'"));
  assert.ok(!source.includes('speechSynthesis'));
  assert.ok(!source.includes('speakEnglish'));
  assert.ok(!source.includes('speakArabic'));
  assert.ok(!source.includes('TEN_DAY_CURRICULUM'));
  // Responsive & accessible touch targets
  assert.ok(source.includes('grid-cols-1 md:grid-cols-2'));
  assert.ok(source.includes('min-h-[46px]') && source.includes('min-h-[48px]'));
});

test('5. ClassroomHomeView and StudentDetailModal isolate Ocean A-O English from Honey and Fun/Train', () => {
  const oceanHomeDay1 = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: makeStudent('ocean', 1),
      onUpdateAvatar: noopAsync,
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onSubmitManualTask: noopManual,
      onUploadRecording: noopUpload,
      onLogout: () => undefined,
    })
  );
  assert.ok(oceanHomeDay1.includes('حرفا A و B — Apple · Ant · Back · Bag'));

  const oceanHomeDay8 = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: makeStudent('ocean', 8),
      onUpdateAvatar: noopAsync,
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onSubmitManualTask: noopManual,
      onUploadRecording: noopUpload,
      onLogout: () => undefined,
    })
  );
  assert.ok(oceanHomeDay8.includes('حرف O / o — Orange'));
  assert.ok(!oceanHomeDay8.includes('House'));

  const modalSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/StudentDetailModal.tsx'),
    'utf8'
  );
  assert.ok(modalSource.includes("student.classroomId === 'ocean'"));
  assert.ok(modalSource.includes('<OceanEnglishLessonView'));
  assert.ok(modalSource.includes('<HoneyEnglishLessonView'));
});

test('6. Ocean Day 10 (A–O) matching splits into balanced LTR mini-boards with cross-browser vertical scrolling', () => {
  const letters = 'ABCDEFGHIJKLMNO'.split('');
  const day10Pairs = letters.map((u) => ({ uppercase: u, lowercase: u.toLowerCase() }));

  // 15 letters split evenly into 3 groups of 5: A–E, F–J, K–O
  const grouped15 = groupCaseMatchPairs(day10Pairs);
  assert.equal(grouped15.length, 3);
  assert.deepEqual(
    grouped15.map((g) => g.map((p) => p.uppercase)),
    [
      ['A', 'B', 'C', 'D', 'E'],
      ['F', 'G', 'H', 'I', 'J'],
      ['K', 'L', 'M', 'N', 'O'],
    ]
  );

  // 7 letters (Day 9 / Honey Day 10) balance into 4 + 3 (never a 1-letter tail)
  const grouped7 = groupCaseMatchPairs(day10Pairs.slice(0, 7));
  assert.equal(grouped7.length, 2);
  assert.deepEqual(
    grouped7.map((g) => g.length),
    [4, 3]
  );

  // Small sets stay as one board
  const grouped4 = groupCaseMatchPairs(day10Pairs.slice(0, 4));
  assert.equal(grouped4.length, 1);

  const day10DragHtml = renderToStaticMarkup(
    React.createElement(CaseDragMatchExercise, {
      theme: 'ocean',
      pairs: day10Pairs,
      matchedPairs: { A: 'a', B: 'b' },
      onMatchSuccess: () => undefined,
      onResetMatches: () => undefined,
    })
  );

  assert.ok(day10DragHtml.includes('data-match-group="A-E"'));
  assert.ok(day10DragHtml.includes('data-match-group="F-J"'));
  assert.ok(day10DragHtml.includes('data-match-group="K-O"'));
  assert.ok(day10DragHtml.includes('dir="ltr"'));
  assert.ok(day10DragHtml.includes('touch-pan-y'));
  assert.ok(day10DragHtml.includes('touch-none select-none'));
  assert.ok(day10DragHtml.includes('A ↔ a ✓'));
  assert.ok(day10DragHtml.includes('B ↔ b ✓'));
  // Every unmatched capital and all 15 lowercase targets are present
  for (const letter of letters) {
    assert.ok(day10DragHtml.includes(`data-drop-lowercase="${letter.toLowerCase()}"`));
    if (letter !== 'A' && letter !== 'B') {
      assert.ok(day10DragHtml.includes(`data-drag-capital="${letter}"`));
    }
  }

  // OceanEnglishLessonView uses hardened flex scrolling across mobile & desktop browsers
  const oceanSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/OceanEnglishLessonView.tsx'),
    'utf8'
  );
  assert.ok(oceanSource.includes('h-dvh max-h-dvh'));
  assert.ok(oceanSource.includes('min-h-0 scroll-area-touch'));
  assert.ok(oceanSource.includes('mainScrollRef.current.scrollTop = 0'));

  const cssSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/index.css'),
    'utf8'
  );
  assert.ok(cssSource.includes('.scroll-area-touch'));
  assert.ok(cssSource.includes('-webkit-overflow-scrolling: touch'));
  assert.ok(cssSource.includes('overscroll-behavior-y: contain'));
  assert.ok(cssSource.includes('touch-action: pan-y'));

  // CaseDragMatchExercise registers window-level pointer tracking & auto-scroll loop
  const dragSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/CaseDragMatchExercise.tsx'),
    'utf8'
  );
  assert.ok(dragSource.includes("window.addEventListener('pointermove'"));
  assert.ok(dragSource.includes("window.addEventListener('pointerup'"));
  assert.ok(dragSource.includes("window.addEventListener('pointercancel'"));
  assert.ok(dragSource.includes('findScrollableAncestor'));
  assert.ok(dragSource.includes('requestAnimationFrame'));
});

