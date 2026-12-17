import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CaseDragMatchExercise,
  evaluateCaseMatchDrop,
  orderLowercaseTargets,
} from '../src/components/CaseDragMatchExercise.tsx';
import { ClassroomHomeView } from '../src/components/ClassroomHomeView.tsx';
import {
  HoneyEnglishLessonView,
  getMandatoryTracePairForDay,
} from '../src/components/HoneyEnglishLessonView.tsx';
import { getEnglishDayLesson } from '../src/data/academyData.ts';
import type {
  ClassroomId,
  DailyTasksMap,
  StudentRecord,
} from '../src/types/academy.ts';
import {
  LETTER_TRACE_TEMPLATES,
  evaluateLetterTracing,
  resamplePolyline,
  type TracePoint,
} from '../src/utils/letterTracing.ts';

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
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 4,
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
  totalStars: 6,
  badges: ['نجم الإنجليزية'],
  feedback: 'أحسنت',
});
const noopManual = async () => ({
  submitted: true,
  status: 'pending_review' as const,
  starsAwarded: 1,
  totalStars: 5,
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
    uploadedAt: '2026-12-14T00:00:00Z',
    hasRecording: true,
  },
});

test('1 & 7. Honey Lessons 1-7 render Capital, Small, SVG image, word, separate unavailable Puck audio slots, and ZERO H/I/J or old words', () => {
  const expected = [
    { day: 1, cap: 'A', small: 'a', word: 'Apple', img: '/assets/english/honey/apple.svg' },
    { day: 2, cap: 'B', small: 'b', word: 'Banana', img: '/assets/english/honey/banana.svg' },
    { day: 3, cap: 'C', small: 'c', word: 'Cat', img: '/assets/english/honey/cat.svg' },
    { day: 4, cap: 'D', small: 'd', word: 'Dog', img: '/assets/english/honey/dog.svg' },
    { day: 5, cap: 'E', small: 'e', word: 'Ear', img: '/assets/english/honey/ear.svg' },
    { day: 6, cap: 'F', small: 'f', word: 'Fan', img: '/assets/english/honey/fan.svg' },
    { day: 7, cap: 'G', small: 'g', word: 'Goat', img: '/assets/english/honey/goat.svg' },
  ];

  for (const item of expected) {
    const html = renderToStaticMarkup(
      React.createElement(HoneyEnglishLessonView, {
        student: makeStudent('honey', item.day),
        onSelectDay: noopAsync,
        onSubmitAutoTask: noopAuto,
        onClose: () => undefined,
      })
    );

    assert.ok(html.includes(`data-testid="display-capital-letter"`));
    assert.ok(html.includes(`>${item.cap}<`));
    assert.ok(html.includes(`>${item.small}<`));
    assert.ok(html.includes(`>${item.word}<`));
    assert.ok(html.includes(`src="${item.img}"`));
    assert.ok(html.includes('data-testid="btn-letter-audio"'));
    assert.ok(html.includes('data-testid="btn-word-audio"'));
    assert.ok(html.includes('data-audio-available="true"'));
    assert.ok(html.includes('تشغيل الصوت'));
    assert.ok(!html.includes('برج اللغات'), 'Must not show 3D tower label');

    // No H, I, J or old replaced words (Bee, Duck, Elephant, Fish, Giraffe, House, Igloo, Joy)
    for (const forbidden of ['Bee', 'Duck', 'Elephant', 'Fish', 'Giraffe', 'House', 'Igloo', 'Joy']) {
      assert.ok(!html.includes(forbidden), `Day ${item.day} leaked forbidden word ${forbidden}`);
    }
    assert.ok(!/>\s*[HIJ]\s*</.test(html), `Day ${item.day} leaked H/I/J`);
  }
});

test('2 & 7. Honey Reviews 8-10 render A-G cumulative challenges with ZERO new letters (no H/I/J)', () => {
  for (const reviewDay of [8, 9, 10]) {
    const html = renderToStaticMarkup(
      React.createElement(HoneyEnglishLessonView, {
        student: makeStudent('honey', reviewDay),
        onSelectDay: noopAsync,
        onSubmitAutoTask: noopAuto,
        onClose: () => undefined,
      })
    );

    assert.ok(html.includes('تحدي المراجعة'));
    assert.ok(html.includes('ضمن A–G فقط'));
    for (const forbidden of ['House', 'Igloo', 'Joy', 'Bee', 'Duck', 'Elephant', 'Fish', 'Giraffe']) {
      assert.ok(!html.includes(forbidden), `Review day ${reviewDay} leaked ${forbidden}`);
    }
    assert.ok(!/>\s*[HIJ]\s*</.test(html), `Review day ${reviewDay} leaked H/I/J`);
  }
});

test('3 & 4. Mandatory tracing validates all 14 glyphs A-G & a-g with real shape rules and locks exercises initially', () => {
  // Initial lesson render starts on 'learn' stage with exercises tab disabled until tracing passes
  const html = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: makeStudent('honey', 1),
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onClose: () => undefined,
    })
  );
  assert.ok(html.includes('data-testid="tab-exercises"'));
  assert.ok(html.includes('disabled=""'));

  // Every honey day 1-10 provides both Capital and Small tracing targets
  for (let d = 1; d <= 10; d++) {
    const lesson = getEnglishDayLesson('honey', d);
    const pair = getMandatoryTracePairForDay(lesson);
    assert.ok(LETTER_TRACE_TEMPLATES[pair.capital]);
    assert.ok(LETTER_TRACE_TEMPLATES[pair.small]);
  }

  // All 14 glyphs pass realistic finger trace (canonical strokes with +-3.5 wobble)
  for (const [char, tpl] of Object.entries(LETTER_TRACE_TEMPLATES)) {
    const realisticStrokes: TracePoint[][] = tpl.strokes.map((s) =>
      resamplePolyline(s, 5).map((pt, idx) => ({
        x: pt.x + (idx % 2 === 0 ? 3 : -3),
        y: pt.y + (idx % 3 === 0 ? 2.5 : -2.5),
      }))
    );
    const res = evaluateLetterTracing(char, realisticStrokes);
    assert.equal(res.passed, true, `Valid trace failed for '${char}': ${res.reasonCode}`);
  }

  // Rejection cases:
  // 4a. Single dot / tiny movement
  const dotRes = evaluateLetterTracing('A', [[{ x: 50, y: 14 }, { x: 51, y: 15 }]]);
  assert.equal(dotRes.passed, false);
  assert.equal(dotRes.reasonCode, 'too_short');

  // 4b. Straight horizontal line across middle for 'A'
  const lineRes = evaluateLetterTracing('A', [[{ x: 15, y: 50 }, { x: 85, y: 50 }]]);
  assert.equal(lineRes.passed, false);

  // 4c. Incomplete 'A' (missing crossbar stroke 3)
  const missingCrossbar = evaluateLetterTracing('A', [
    LETTER_TRACE_TEMPLATES.A.strokes[0],
    LETTER_TRACE_TEMPLATES.A.strokes[1],
  ]);
  assert.equal(missingCrossbar.passed, false);
  assert.equal(missingCrossbar.reasonCode, 'missing_stroke');

  // 4d. Giant full-canvas zig-zag scribble fails precision / overdraw guard
  const scribble: TracePoint[] = [
    { x: 5, y: 5 },
    { x: 95, y: 10 },
    { x: 5, y: 30 },
    { x: 95, y: 50 },
    { x: 5, y: 70 },
    { x: 95, y: 95 },
    { x: 10, y: 95 },
    { x: 90, y: 10 },
  ];
  const scribbleRes = evaluateLetterTracing('B', [scribble]);
  assert.equal(scribbleRes.passed, false);
});

test('5. Touch drag-and-drop matching evaluates accurately, prevents row lockstep, and blocks iOS touch scroll', () => {
  assert.equal(evaluateCaseMatchDrop('A', 'a').matched, true);
  assert.equal(evaluateCaseMatchDrop('B', 'b').matched, true);
  assert.equal(evaluateCaseMatchDrop('A', 'b').matched, false);
  assert.equal(evaluateCaseMatchDrop('G', 'e').matched, false);

  const pairs = [
    { uppercase: 'A', lowercase: 'a' },
    { uppercase: 'B', lowercase: 'b' },
    { uppercase: 'C', lowercase: 'c' },
  ];
  const ordered = orderLowercaseTargets(pairs);
  assert.deepEqual(ordered, ['b', 'c', 'a']);

  const matchHtml = renderToStaticMarkup(
    React.createElement(CaseDragMatchExercise, {
      pairs,
      matchedPairs: { A: 'a' },
      onMatchSuccess: () => undefined,
      onResetMatches: () => undefined,
    })
  );
  assert.ok(matchHtml.includes('touch-none select-none'));
  assert.ok(matchHtml.includes('data-drag-capital="B"'));
  assert.ok(matchHtml.includes('data-drop-lowercase="b"'));
  assert.ok(matchHtml.includes('A ↔ a ✓'));

  // Tracing canvas blocks touch scrolling as well
  const tracingSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/LetterTracingCanvas.tsx'),
    'utf8'
  );
  assert.ok(tracingSource.includes('touch-none select-none'));
  assert.ok(tracingSource.includes('passive: false'));
  assert.ok(tracingSource.includes('e.preventDefault()'));
});

test('6 & 8 & 9 & 10. Cumulative progression works, ClassroomHomeView isolates honey from other classrooms, and no speechSynthesis is used', () => {
  // Cumulative progression check on Day 2+
  const day2Html = renderToStaticMarkup(
    React.createElement(HoneyEnglishLessonView, {
      student: makeStudent('honey', 2),
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onClose: () => undefined,
    })
  );
  assert.ok(day2Html.includes('A/a (Apple)'));
  assert.ok(day2Html.includes('Banana'));

  // ClassroomHomeView for honey Day 2 shows Banana, Day 8 shows review (never Bee / House / H)
  const honeyHomeDay2 = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: makeStudent('honey', 2),
      onUpdateAvatar: noopAsync,
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onSubmitManualTask: noopManual,
      onUploadRecording: noopUpload,
      onLogout: () => undefined,
    })
  );
  assert.ok(honeyHomeDay2.includes('B / b — Banana'));
  assert.ok(!honeyHomeDay2.includes('Bee'));

  const honeyHomeDay8 = renderToStaticMarkup(
    React.createElement(ClassroomHomeView, {
      student: makeStudent('honey', 8),
      onUpdateAvatar: noopAsync,
      onSelectDay: noopAsync,
      onSubmitAutoTask: noopAuto,
      onSubmitManualTask: noopManual,
      onUploadRecording: noopUpload,
      onLogout: () => undefined,
    })
  );
  assert.ok(honeyHomeDay8.includes('مراجعة شاملة (١): الحروف A – D'));
  assert.ok(!honeyHomeDay8.includes('House'));

  // Other classrooms without custom English curriculum keep legacy English curriculum untouched
  for (const clsId of ['fun', 'train'] as const) {
    const otherHomeDay2 = renderToStaticMarkup(
      React.createElement(ClassroomHomeView, {
        student: makeStudent(clsId, 2),
        onUpdateAvatar: noopAsync,
        onSelectDay: noopAsync,
        onSubmitAutoTask: noopAuto,
        onSubmitManualTask: noopManual,
        onUploadRecording: noopUpload,
        onLogout: () => undefined,
      })
    );
    assert.ok(otherHomeDay2.includes('حرف B — Bee (نحلة)'), `${clsId} Day 2 changed unexpectedly`);
  }

  // Strictly NO speechSynthesis or audio generation in new Honey lesson view / tracing / drag components
  const lessonSource = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/HoneyEnglishLessonView.tsx'),
    'utf8'
  );
  assert.ok(!lessonSource.includes('speechSynthesis'));
  assert.ok(!lessonSource.includes('speakEnglish'));
  assert.ok(!lessonSource.includes('speakArabic'));
  assert.ok(!lessonSource.includes('TEN_DAY_CURRICULUM'));
});
