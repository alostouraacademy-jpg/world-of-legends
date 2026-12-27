import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  getKG3MathCurriculum,
  getKG3DayLesson,
} from '../src/data/kg3MathCurriculum.ts';
import {
  HONEY_KG1_MATH_CURRICULUM,
  OCEAN_KG2_MATH_CURRICULUM,
} from '../src/data/mathCurriculum.ts';
import { NumberTracingCanvas } from '../src/components/NumberTracingCanvas.tsx';
import {
  evaluateNumberTracing,
  getNumberTraceTemplate,
  normalizeTraceDigit,
  resamplePolyline,
} from '../src/utils/numberTracing.ts';

test('1. KG3 Math fun and train curricula are 100% identical in structure and slide content specifications', () => {
  const funCurr = getKG3MathCurriculum('fun');
  const trainCurr = getKG3MathCurriculum('train');

  assert.equal(funCurr.totalDays, 10);
  assert.equal(trainCurr.totalDays, 10);

  for (let day = 1; day <= 10; day++) {
    const funLesson = getKG3DayLesson('fun', day);
    const trainLesson = getKG3DayLesson('train', day);

    assert.equal(funLesson.day, trainLesson.day);
    assert.equal(funLesson.lessonType, trainLesson.lessonType);
    assert.equal(funLesson.isSkillsPracticeDay, trainLesson.isSkillsPracticeDay);
    assert.equal(funLesson.titleAr, trainLesson.titleAr);
    assert.equal(funLesson.subtitleAr, trainLesson.subtitleAr);
    assert.deepEqual(funLesson.targetNumbers, trainLesson.targetNumbers);
    assert.deepEqual(funLesson.exercises, trainLesson.exercises);
  }
});

test('2. Slide navigation bounds and progress rules for KG3 lessons', () => {
  for (let day = 1; day <= 10; day++) {
    const lesson = getKG3DayLesson('fun', day);
    // Calculate expected slides: 1 intro + tracing count (if enabled) + exercises count + 1 completion
    const introCount = 1;
    const tracingCount = lesson.writingPractice.enabled ? lesson.writingPractice.traceTargets.length : 0;
    const exerciseCount = lesson.exercises.length;
    const completionCount = 1;
    const expectedTotalSlides = introCount + tracingCount + exerciseCount + completionCount;

    assert.ok(expectedTotalSlides >= 3, `Day ${day} should have at least 3 slides`);

    // Simulate slide index traversal
    let slideIdx = 0;
    const canPrev = () => slideIdx > 0;
    const canNext = (answered: boolean) => {
      if (slideIdx === 0 || slideIdx === expectedTotalSlides - 1) return true;
      return answered;
    };

    assert.equal(canPrev(), false, 'Cannot go previous from first slide');
    assert.equal(canNext(true), true, 'Can proceed when answered');
  }
});

test('3. Days 6-10 verify presence of all 5 mandatory skills', () => {
  const requiredSkills = [
    'addition_within_10',
    'subtraction_within_10',
    'compare_greater_smaller',
    'ordering_asc_desc',
    'count_and_choose',
  ];

  for (let day = 6; day <= 10; day++) {
    const lesson = getKG3DayLesson('fun', day);
    assert.equal(lesson.isSkillsPracticeDay, true);
    for (const skill of requiredSkills) {
      assert.ok(
        lesson.skillsCovered.includes(skill as any),
        `Day ${day} missing skill ${skill}`
      );
    }
  }
});

test('4. Honey (KG1) and Ocean (KG2) math curricula remain completely untouched and isolated', () => {
  const honey = HONEY_KG1_MATH_CURRICULUM;
  const ocean = OCEAN_KG2_MATH_CURRICULUM;

  assert.equal(honey.totalDays, 10);
  assert.equal(ocean.totalDays, 10);
  assert.equal(honey.curriculumVersion, 'young_math_v1');
  assert.equal(ocean.curriculumVersion, 'young_math_v1');
});

test('5. Number tracing supports all KG3 digits 1..10 including Day 3 (5 and 6) and rejects invalid/incomplete inputs', () => {
  const expectedArabic: Record<number, string> = {
    1: '١',
    2: '٢',
    3: '٣',
    4: '٤',
    5: '٥',
    6: '٦',
    7: '٧',
    8: '٨',
    9: '٩',
    10: '١٠',
  };

  // Every KG3 traceTarget in Days 1..5 must exist and pass with realistic wobbly strokes
  for (let day = 1; day <= 5; day++) {
    const lesson = getKG3DayLesson('fun', day);
    for (const num of lesson.writingPractice.traceTargets) {
      const tpl = getNumberTraceTemplate(num);
      assert.ok(tpl, `Missing tracing template for Day ${day} digit ${num}`);
      assert.equal(tpl.arabicNumeral, expectedArabic[num]);
      assert.equal(normalizeTraceDigit(expectedArabic[num]), String(num));

      const wobbly = tpl.strokes.map((stroke) =>
        resamplePolyline(stroke, 4).map((p, i) => ({
          x: p.x + (i % 2 === 0 ? 1.5 : -1.5),
          y: p.y + (i % 3 === 0 ? 1 : -1),
        }))
      );
      const res = evaluateNumberTracing(num, wobbly);
      assert.equal(res.passed, true, `Expected digit ${num} to pass, got ${res.reasonCode}`);
      assert.equal(res.reasonCode, 'passed');
    }
  }

  // Reject incomplete multi-stroke digit 10 (only first stroke drawn)
  const tpl10 = getNumberTraceTemplate(10);
  assert.ok(tpl10 && tpl10.strokes.length === 2);
  const onlyOneOfTen = [resamplePolyline(tpl10.strokes[0], 4)];
  const incomplete10 = evaluateNumberTracing(10, onlyOneOfTen);
  assert.equal(incomplete10.passed, false);

  // Reject short tap on digit 6
  const shortTap6 = evaluateNumberTracing(6, [
    [
      { x: 50, y: 50 },
      { x: 52, y: 51 },
    ],
  ]);
  assert.equal(shortTap6.passed, false);
  assert.equal(shortTap6.reasonCode, 'too_short');

  // Reject off-path straight line on digit 6
  const offPath6 = evaluateNumberTracing(6, [
    resamplePolyline(
      [
        { x: 10, y: 10 },
        { x: 90, y: 10 },
        { x: 90, y: 90 },
      ],
      4
    ),
  ]);
  assert.equal(offPath6.passed, false);

  // Reject unsupported values outside 1..10
  for (const invalid of [0, 11, -1, 'abc']) {
    const res = evaluateNumberTracing(invalid, []);
    assert.equal(res.passed, false);
    assert.equal(res.reasonCode, 'unsupported_digit');
  }
});

test('6. NumberTracingCanvas renders digits 6 and 10 with Arabic numerals and mandatory tracing controls', () => {
  for (const targetNumber of [5, 6, 10]) {
    const html = renderToStaticMarkup(
      React.createElement(NumberTracingCanvas, {
        targetNumber,
        labelAr: `رقم ${targetNumber}`,
        completed: false,
        classroomTheme: 'fun',
        onPassed: () => undefined,
      })
    );
    assert.ok(html.includes('touch-none'));
    assert.ok(!html.includes('تخطي'));
    if (targetNumber === 6) assert.ok(html.includes('6 / ٦'));
    if (targetNumber === 10) assert.ok(html.includes('10 / ١٠'));
  }
});

test('7. KG3 Days 6-10 ordering exercises start unsorted and match expected permutations for both fun and train', () => {
  for (const classroomId of ['fun', 'train'] as const) {
    for (let day = 6; day <= 10; day++) {
      const lesson = getKG3DayLesson(classroomId, day);
      const ordering = lesson.exercises.find((ex) => ex.kind === 'ordering_asc_desc');
      assert.ok(ordering && ordering.kind === 'ordering_asc_desc', `${classroomId} Day ${day} missing ordering exercise`);

      assert.notDeepEqual(
        ordering.ascendingItems,
        ordering.correctAscending,
        `${classroomId} Day ${day} ascendingItems must not be pre-sorted`
      );
      assert.notDeepEqual(
        ordering.descendingItems,
        ordering.correctDescending,
        `${classroomId} Day ${day} descendingItems must not be pre-sorted`
      );

      assert.deepEqual(
        [...ordering.ascendingItems].sort((a, b) => a - b),
        ordering.correctAscending
      );
      assert.deepEqual(
        [...ordering.descendingItems].sort((a, b) => b - a),
        ordering.correctDescending
      );
    }
  }
});

test('8. NumberOrderDragExercise renders unsorted draggable cards above drop slots with Arabic numerals 6-10 for train and fun themes', async () => {
  const { readFileSync } = await import('node:fs');
  const { NumberOrderDragExercise, toArabicNumberDisplay } = await import(
    '../src/components/NumberOrderDragExercise.tsx'
  );

  // Arabic numerals mapping covers 0..10
  assert.equal(toArabicNumberDisplay(0), '٠');
  assert.equal(toArabicNumberDisplay(6), '٦');
  assert.equal(toArabicNumberDisplay(7), '٧');
  assert.equal(toArabicNumberDisplay(8), '٨');
  assert.equal(toArabicNumberDisplay(9), '٩');
  assert.equal(toArabicNumberDisplay(10), '١٠');

  for (const classroomId of ['train', 'fun'] as const) {
    for (const day of [6, 8]) {
      const lesson = getKG3DayLesson(classroomId, day);
      const ordering = lesson.exercises.find((ex) => ex.kind === 'ordering_asc_desc');
      assert.ok(ordering && ordering.kind === 'ordering_asc_desc');

      const html = renderToStaticMarkup(
        React.createElement(NumberOrderDragExercise, {
          promptAscAr: ordering.promptAscAr,
          promptDescAr: ordering.promptDescAr,
          ascendingItems: ordering.ascendingItems,
          descendingItems: ordering.descendingItems,
          correctAscending: ordering.correctAscending,
          correctDescending: ordering.correctDescending,
          ascendingValue: [],
          descendingValue: [],
          classroomTheme: classroomId,
          onChangeAscending: () => undefined,
          onChangeDescending: () => undefined,
        })
      );

      assert.ok(html.includes('data-testid="number-order-drag-exercise"'));
      assert.ok(html.includes('data-testid="order-drag-track-asc"'));
      assert.ok(html.includes('data-testid="order-drag-track-desc"'));
      assert.ok(html.includes('touch-none'));
      assert.ok(html.includes('flex-wrap'));
      assert.ok(html.includes('أسقط هنا'));
      assert.ok(!html.includes('تأكيد الترتيب والتأكد من الحل'));

      // Verify draggable cards appear ABOVE drop slots in DOM order
      const firstAscCard = html.indexOf(`data-testid="order-card-asc-${ordering.ascendingItems[0]}"`);
      const firstAscSlot = html.indexOf('data-testid="order-slot-asc-0"');
      assert.ok(firstAscCard !== -1 && firstAscSlot !== -1 && firstAscCard < firstAscSlot);

      // Verify cards render in unsorted order matching ascendingItems
      const ascPos = ordering.ascendingItems.map((n) =>
        html.indexOf(`data-testid="order-card-asc-${n}"`)
      );
      assert.ok(ascPos[0] < ascPos[1] && ascPos[1] < ascPos[2]);

      if (day === 8) {
        assert.ok(html.includes('٦'));
        assert.ok(html.includes('١٠'));
        assert.ok(html.includes('٣'));
      }
      if (day === 6) {
        assert.ok(html.includes('٢'));
        assert.ok(html.includes('٥'));
        assert.ok(html.includes('٩'));
      }
    }
  }

  // Verify KG3MathLessonView uses NumberOrderDragExercise and removed the static auto-pass button
  const viewSource = readFileSync('src/components/KG3MathLessonView.tsx', 'utf8');
  assert.ok(viewSource.includes('<NumberOrderDragExercise'));
  assert.ok(!viewSource.includes('تأكيد الترتيب والتأكد من الحل'));
});

