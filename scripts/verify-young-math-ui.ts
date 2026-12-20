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
    stars: 12,
    badges: [],
    currentDay,
    days,
  };
}

const noopAsync = async () => undefined;

test('1. Number tracing templates 1-5 pass realistic wobbly child strokes and reject invalid shapes', () => {
  for (let num = 1; num <= 5; num++) {
    const digit = String(num) as TraceableDigit;
    const template = NUMBER_TRACE_TEMPLATES[digit];
    assert.ok(template);
    assert.ok(template.strokes.length >= 1);

    const goodStrokes: NumberTracePoint[][] = template.strokes.map((strokePoints) =>
      strokePoints.map((pt, idx) => ({
        x: pt.x + (idx % 2 === 0 ? 1.5 : -1.5),
        y: pt.y + (idx % 3 === 0 ? 1 : -1),
      }))
    );

    const result = evaluateNumberTracing(digit, goodStrokes);
    assert.equal(result.passed, true, `Tracing digit ${digit} failed with realistic stroke`);
  }

  const badStroke: NumberTracePoint[] = [
    { x: 10, y: 10 },
    { x: 12, y: 12 },
  ];
  const badResult = evaluateNumberTracing(1, [badStroke]);
  assert.equal(badResult.passed, false);
});

test('2. NumberTracingCanvas blocks iOS scroll, supports honey & ocean themes, and has NO skip button', () => {
  for (const theme of ['honey', 'ocean'] as const) {
    const html = renderToStaticMarkup(
      React.createElement(NumberTracingCanvas, {
        targetNumber: 1,
        labelAr: 'رقم ١',
        completed: false,
        classroomTheme: theme,
        onPassed: () => undefined,
      })
    );

    assert.ok(html.includes('touch-none'));
    assert.ok(!html.includes('تخطي'));
    assert.ok(!html.includes('skip'));
  }
});

test('3. NumberOrderDragExercise enforces ascending/descending placement, snap-back rejection, and touch-none dragging', () => {
  const ascendingItems = [2, 1, 3];
  const descendingItems = [3, 1, 2];
  const correctAscending = [1, 2, 3];
  const correctDescending = [3, 2, 1];

  assert.equal(checkOrderSlotPlacement({ draggedNumber: 2, slotIndex: 0, expectedSequence: correctAscending }).valid, false);
  assert.equal(checkOrderSlotPlacement({ draggedNumber: 1, slotIndex: 0, expectedSequence: correctAscending }).valid, true);

  assert.equal(isOrderSequenceComplete([1, 2, 3], correctAscending), true);
  assert.equal(isOrderSequenceComplete([2, 1, 3], correctAscending), false);

  const html = renderToStaticMarkup(
    React.createElement(NumberOrderDragExercise, {
      promptAscAr: 'تصاعدي',
      promptDescAr: 'تنازلي',
      ascendingItems,
      descendingItems,
      correctAscending,
      correctDescending,
      ascendingValue: [],
      descendingValue: [],
      classroomTheme: 'honey',
      onChangeAscending: () => undefined,
      onChangeDescending: () => undefined,
    })
  );

  assert.ok(html.includes('touch-none'));
});

test('4. YoungLearnersMathLessonView renders "عالم الأرقام" with slide structure, distinct honey/ocean themes, and identical curriculum content', () => {
  assert.notEqual(YOUNG_MATH_THEMES.honey.headerBg, YOUNG_MATH_THEMES.ocean.headerBg);
  assert.notEqual(YOUNG_MATH_THEMES.honey.heroBg, YOUNG_MATH_THEMES.ocean.heroBg);
  assert.notEqual(YOUNG_MATH_THEMES.honey.pageBg, YOUNG_MATH_THEMES.ocean.pageBg);

  const academySettings: any = { openedDays: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] };

  for (const classroomId of ['honey', 'ocean'] as const) {
    const day1Html = renderToStaticMarkup(
      React.createElement(YoungLearnersMathLessonView, {
        student: makeStudent(classroomId, 1),
        classroomId,
        dayIndex: 1,
        academySettings,
        academySettingsLoaded: true,
        academySettingsError: null,
        onSelectDay: noopAsync,
        onClose: () => undefined,
      })
    );

    assert.ok(day1Html.includes('عالم الأرقام'));
    assert.ok(day1Html.includes(`data-classroom-theme="${classroomId}"`));
    assert.ok(day1Html.includes('الشريحة'));
    assert.ok(!day1Html.includes('قصر الرياضيات'), 'Must not include 3D city tower label');
  }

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

    assert.ok(honeyHtml.includes('bg-[#FFFDF7]'));
    assert.ok(honeyHtml.includes('فصل العسل KG1'));
    assert.ok(oceanHtml.includes('bg-[#F0FDFA]'));
    assert.ok(oceanHtml.includes('فصل المحيط KG2'));
  }
});

test('5. Local preview evaluator checks Days 1-10 accurately and components adhere to isolation & clean runtime rules', () => {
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
  }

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
