import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  NumberOrderDragExercise,
  checkOrderSlotPlacement,
  isOrderSequenceComplete,
} from '../src/components/NumberOrderDragExercise.tsx';
import { NumberTracingCanvas } from '../src/components/NumberTracingCanvas.tsx';
import {
  YOUNG_MATH_THEMES,
  YoungLearnersMathLessonView,
  evaluateLocalMathExercisesPreview,
} from '../src/components/YoungLearnersMathLessonView.tsx';
import { getMathDayLesson } from '../src/data/mathCurriculum.ts';
import type {
  ClassroomId,
  DailyTasksMap,
  StudentRecord,
  YoungLearnersMathExerciseSubmission,
} from '../src/types/academy.ts';
import {
  NUMBER_TRACE_TEMPLATES,
  evaluateNumberTracing,
  resamplePolyline,
  type NumberTracePoint,
  type TraceableDigit,
} from '../src/utils/numberTracing.ts';

function makeStudent(classroomId: ClassroomId, currentDay = 1): StudentRecord {
  const days: Record<number, DailyTasksMap> = {};
  for (let d = 1; d <= 10; d++) {
    days[d] = {
      english: { status: 'not_started' },
      noor: { status: 'not_started' },
      quran: { status: 'not_started' },
      math: { status: 'not_started' },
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
    stars: 6,
    badges: [],
    currentDay,
    days,
  };
}

const noopAsync = async () => undefined;

test('1. Number tracing templates 1-5 pass realistic wobbly child strokes and reject invalid shapes', () => {
  const digits: TraceableDigit[] = ['1', '2', '3', '4', '5'];

  for (const digit of digits) {
    const tpl = NUMBER_TRACE_TEMPLATES[digit];
    assert.ok(tpl, `Missing template for digit ${digit}`);

    const realisticStrokes: NumberTracePoint[][] = tpl.strokes.map((s) =>
      resamplePolyline(s, 5).map((pt, idx) => ({
        x: pt.x + (idx % 2 === 0 ? 3 : -3),
        y: pt.y + (idx % 3 === 0 ? 2.5 : -2.5),
      }))
    );

    const res = evaluateNumberTracing(digit, realisticStrokes);
    assert.equal(
      res.passed,
      true,
      `Valid trace failed for digit '${digit}': ${res.reasonCode} (${JSON.stringify(res.metrics)})`
    );
  }

  // Also test Arabic numeral normalization
  assert.equal(
    evaluateNumberTracing('٢', NUMBER_TRACE_TEMPLATES['2'].strokes).passed,
    true
  );

  // Rejections:
  // a) Single tap / very short trace
  const shortRes = evaluateNumberTracing(1, [
    [
      { x: 50, y: 14 },
      { x: 51, y: 16 },
    ],
  ]);
  assert.equal(shortRes.passed, false);
  assert.equal(shortRes.reasonCode, 'too_short');

  // b) Horizontal line across middle instead of vertical '1'
  const wrongLineFor1 = evaluateNumberTracing(1, [
    [
      { x: 20, y: 50 },
      { x: 80, y: 50 },
    ],
  ]);
  assert.equal(wrongLineFor1.passed, false);
  assert.equal(wrongLineFor1.reasonCode, 'off_path');

  // c) Straight vertical line instead of curved '3'
  const straightFor3 = evaluateNumberTracing(3, [
    [
      { x: 25, y: 15 },
      { x: 25, y: 85 },
    ],
  ]);
  assert.equal(straightFor3.passed, false);

  // d) Incomplete '4' (only stroke 0 without vertical stem stroke 1)
  const incomplete4 = evaluateNumberTracing(4, [
    NUMBER_TRACE_TEMPLATES['4'].strokes[0],
  ]);
  assert.equal(incomplete4.passed, false);
  assert.equal(incomplete4.reasonCode, 'missing_stroke');

  // e) Full-canvas zig-zag scribble fails for '5'
  const scribble: NumberTracePoint[] = [
    { x: 5, y: 5 },
    { x: 95, y: 12 },
    { x: 5, y: 34 },
    { x: 95, y: 55 },
    { x: 5, y: 74 },
    { x: 95, y: 95 },
    { x: 10, y: 90 },
    { x: 90, y: 10 },
  ];
  const scribbleRes = evaluateNumberTracing(5, [scribble]);
  assert.equal(scribbleRes.passed, false);
});

test('2. NumberTracingCanvas blocks iOS scroll, supports honey & ocean themes, and has NO skip button', () => {
  const source = fs.readFileSync(
    path.resolve(process.cwd(), 'src/components/NumberTracingCanvas.tsx'),
    'utf8'
  );
  assert.ok(source.includes('touch-none select-none'));
  assert.ok(source.includes('passive: false'));
  assert.ok(source.includes('e.preventDefault()'));
  assert.ok(!source.includes('تخطي'), 'Must never provide a tracing skip button');

  const honeyHtml = renderToStaticMarkup(
    React.createElement(NumberTracingCanvas, {
      targetNumber: 3,
      targetArabic: '٣',
      labelAr: 'تتبّع الرقم (3)',
      classroomTheme: 'honey',
      onPassed: () => undefined,
    })
  );
  assert.ok(honeyHtml.includes('data-testid="number-tracing-canvas-3"'));
  assert.ok(honeyHtml.includes('touch-none select-none'));
  assert.ok(honeyHtml.includes('border-amber-200'));
  assert.ok(!honeyHtml.includes('تخطي'));

  const oceanHtml = renderToStaticMarkup(
    React.createElement(NumberTracingCanvas, {
      targetNumber: 3,
      targetArabic: '٣',
      labelAr: 'تتبّع الرقم (3)',
      classroomTheme: 'ocean',
      onPassed: () => undefined,
    })
  );
  assert.ok(oceanHtml.includes('border-cyan-200'));
  assert.ok(!oceanHtml.includes('تخطي'));
});

test('3. NumberOrderDragExercise enforces ascending/descending placement, snap-back rejection, and touch-none dragging', () => {
  // Wrong slot drops must return valid: false (triggering immediate snap-back)
  assert.equal(
    checkOrderSlotPlacement({
      draggedNumber: 5,
      slotIndex: 0,
      expectedSequence: [1, 3, 5],
    }).valid,
    false
  );
  assert.equal(
    checkOrderSlotPlacement({
      draggedNumber: 1,
      slotIndex: 0,
      expectedSequence: [1, 3, 5],
    }).valid,
    true
  );

  // Descending order check
  assert.equal(
    checkOrderSlotPlacement({
      draggedNumber: 1,
      slotIndex: 0,
      expectedSequence: [5, 3, 1],
    }).valid,
    false
  );
  assert.equal(
    checkOrderSlotPlacement({
      draggedNumber: 5,
      slotIndex: 0,
      expectedSequence: [5, 3, 1],
    }).valid,
    true
  );

  assert.equal(isOrderSequenceComplete([1, 3, 5], [1, 3, 5]), true);
  assert.equal(isOrderSequenceComplete([1, null, 5], [1, 3, 5]), false);

  const html = renderToStaticMarkup(
    React.createElement(NumberOrderDragExercise, {
      promptAscAr: 'رتّب تصاعديًا',
      promptDescAr: 'رتّب تنازليًا',
      ascendingItems: [3, 1, 2],
      descendingItems: [1, 3, 2],
      correctAscending: [1, 2, 3],
      correctDescending: [3, 2, 1],
      ascendingValue: [],
      descendingValue: [],
      classroomTheme: 'ocean',
      onChangeAscending: () => undefined,
      onChangeDescending: () => undefined,
    })
  );

  assert.ok(html.includes('data-testid="order-drag-track-asc"'));
  assert.ok(html.includes('data-testid="order-drag-track-desc"'));
  assert.ok(html.includes('touch-none select-none'));
  assert.ok(html.includes('data-testid="order-card-asc-3"'));
  assert.ok(html.includes('data-testid="order-slot-desc-0"'));
});

test('4. YoungLearnersMathLessonView renders "عالم الأرقام" with distinct honey/ocean themes and identical curriculum content', () => {
  // Themes differ visually
  assert.notEqual(YOUNG_MATH_THEMES.honey.headerBg, YOUNG_MATH_THEMES.ocean.headerBg);
  assert.notEqual(YOUNG_MATH_THEMES.honey.heroBg, YOUNG_MATH_THEMES.ocean.heroBg);
  assert.notEqual(YOUNG_MATH_THEMES.honey.pageBg, YOUNG_MATH_THEMES.ocean.pageBg);

  // Days 1-5: exercises tab is locked initially until tracing completes
  for (const classroomId of ['honey', 'ocean'] as const) {
    const day1Html = renderToStaticMarkup(
      React.createElement(YoungLearnersMathLessonView, {
        student: makeStudent(classroomId, 1),
        classroomId,
        dayIndex: 1,
        onSelectDay: noopAsync,
        onClose: () => undefined,
      })
    );

    assert.ok(day1Html.includes('عالم الأرقام'));
    assert.ok(day1Html.includes(`data-classroom-theme="${classroomId}"`));
    assert.ok(day1Html.includes('data-testid="tab-math-exercises"'));
    assert.ok(day1Html.includes('disabled=""'));
    assert.ok(!day1Html.includes('قصر الرياضيات'), 'Must not include 3D city tower label');
  }

  // Days 6-10: all 4 skills appear daily for BOTH honey and ocean, with identical curriculum items
  for (let day = 6; day <= 10; day++) {
    const honeyLesson = getMathDayLesson('honey', day);
    const oceanLesson = getMathDayLesson('ocean', day);
    assert.deepEqual(honeyLesson.exercises, oceanLesson.exercises);

    const honeyHtml = renderToStaticMarkup(
      React.createElement(YoungLearnersMathLessonView, {
        student: makeStudent('honey', day),
        classroomId: 'honey',
        dayIndex: day,
        onSelectDay: noopAsync,
        onClose: () => undefined,
      })
    );
    const oceanHtml = renderToStaticMarkup(
      React.createElement(YoungLearnersMathLessonView, {
        student: makeStudent('ocean', day),
        classroomId: 'ocean',
        dayIndex: day,
        onSelectDay: noopAsync,
        onClose: () => undefined,
      })
    );

    // Distinct visual classroom tokens
    assert.ok(honeyHtml.includes('bg-[#FFFDF7]'));
    assert.ok(honeyHtml.includes('فصل العسل KG1'));
    assert.ok(oceanHtml.includes('bg-[#F0FDFA]'));
    assert.ok(oceanHtml.includes('فصل المحيط KG2'));

    // All 4 skills present on every Day 6-10
    for (const html of [honeyHtml, oceanHtml]) {
      assert.ok(html.includes(`data-testid="math-exercise-day${day}_addition"`));
      assert.ok(html.includes(`data-testid="math-exercise-day${day}_compare"`));
      assert.ok(html.includes(`data-testid="math-exercise-day${day}_ordering"`));
      assert.ok(html.includes(`data-testid="math-exercise-day${day}_prev_next"`));
      assert.ok(html.includes('المهارة ١: الجمع ضمن ١–٥'));
      assert.ok(html.includes('المهارة ٢: الأكبر والأصغر'));
      assert.ok(html.includes('المهارة ٣: الترتيب التصاعدي والتنازلي'));
      assert.ok(html.includes('المهارة ٤: العدد السابق والعدد اللاحق'));
    }
  }
});

test('5. Local preview evaluator checks Days 1-10 accurately and Phase 2 components adhere to isolation & clean runtime rules', () => {
  for (let day = 1; day <= 10; day++) {
    const lesson = getMathDayLesson('honey', day);
    const correctSubmissions: YoungLearnersMathExerciseSubmission[] =
      lesson.exercises.map((ex) => {
        if (ex.kind === 'count_and_choose') {
          return { id: ex.id, kind: ex.kind, selectedNumber: ex.correctNumber };
        }
        if (ex.kind === 'choose_target_number') {
          return { id: ex.id, kind: ex.kind, selectedNumber: ex.correctNumber };
        }
        if (ex.kind === 'addition_within_5') {
          return { id: ex.id, kind: ex.kind, selectedNumber: ex.correctSum };
        }
        if (ex.kind === 'compare_greater_smaller') {
          return {
            id: ex.id,
            kind: ex.kind,
            greaterNumber: ex.correctGreater,
            smallerNumber: ex.correctSmaller,
          };
        }
        if (ex.kind === 'ordering_asc_desc') {
          return {
            id: ex.id,
            kind: ex.kind,
            ascending: [...ex.correctAscending],
            descending: [...ex.correctDescending],
          };
        }
        return {
          id: ex.id,
          kind: ex.kind,
          previousNumber: ex.correctPrevious,
          nextNumber: ex.correctNext,
        };
      });

    const ok = evaluateLocalMathExercisesPreview(lesson, correctSubmissions);
    assert.equal(ok.allCorrect, true, `Day ${day} failed local preview check`);

    // Wrong first exercise must fail
    const broken = [...correctSubmissions];
    const first = broken[0];
    if ('selectedNumber' in first) {
      broken[0] = { ...first, selectedNumber: 99 };
    }
    const fail = evaluateLocalMathExercisesPreview(lesson, broken);
    assert.equal(fail.allCorrect, false);
  }

  // Ensure Phase 2 UI files avoid TEN_DAY_CURRICULUM, speechSynthesis, window.alert, window.open
  for (const filePath of [
    'src/components/YoungLearnersMathLessonView.tsx',
    'src/components/NumberTracingCanvas.tsx',
    'src/components/NumberOrderDragExercise.tsx',
    'src/utils/numberTracing.ts',
  ]) {
    const content = fs.readFileSync(path.resolve(process.cwd(), filePath), 'utf8');
    assert.ok(!content.includes('TEN_DAY_CURRICULUM'), `${filePath} should not import legacy TEN_DAY_CURRICULUM`);
    assert.ok(!content.includes('speechSynthesis'), `${filePath} should not use speechSynthesis`);
    assert.ok(!content.includes('window.alert'), `${filePath} should not use window.alert`);
    assert.ok(!content.includes('window.open'), `${filePath} should not use window.open`);
  }
});
