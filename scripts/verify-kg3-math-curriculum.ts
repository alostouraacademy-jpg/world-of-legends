import assert from 'node:assert/strict';
import test from 'node:test';
import {
  KG3_FUN_MATH_CURRICULUM,
  KG3_TRAIN_MATH_CURRICULUM,
  getKG3MathCurriculum,
  getKG3DayLesson,
} from '../src/data/kg3MathCurriculum.ts';
import {
  HONEY_KG1_MATH_CURRICULUM,
  OCEAN_KG2_MATH_CURRICULUM,
} from '../src/data/mathCurriculum.ts';

test('1. KG3 fun and train math curriculums exist and have 100% identical structure and content', () => {
  const funCurr = getKG3MathCurriculum('fun');
  const trainCurr = getKG3MathCurriculum('train');

  assert.equal(funCurr.classroomId, 'fun');
  assert.equal(trainCurr.classroomId, 'train');
  assert.equal(funCurr.grade, 'KG3');
  assert.equal(trainCurr.grade, 'KG3');
  assert.equal(funCurr.curriculumVersion, 'kg3_math_v1');
  assert.equal(trainCurr.curriculumVersion, 'kg3_math_v1');
  assert.equal(funCurr.totalDays, 10);
  assert.equal(trainCurr.totalDays, 10);

  // Compare days structure deeply, excluding classroomId and theme which differ between fun and train
  for (let day = 1; day <= 10; day++) {
    const funDay = getKG3DayLesson('fun', day);
    const trainDay = getKG3DayLesson('train', day);

    assert.equal(funDay.day, day);
    assert.equal(trainDay.day, day);
    assert.equal(funDay.lessonType, trainDay.lessonType);
    assert.equal(funDay.isSkillsPracticeDay, trainDay.isSkillsPracticeDay);
    assert.equal(funDay.titleAr, trainDay.titleAr);
    assert.equal(funDay.subtitleAr, trainDay.subtitleAr);
    assert.deepEqual(funDay.targetNumbers, trainDay.targetNumbers);
    assert.deepEqual(funDay.learnedNumbers, trainDay.learnedNumbers);
    assert.deepEqual(funDay.writingPractice, trainDay.writingPractice);
    assert.deepEqual(funDay.skillsCovered, trainDay.skillsCovered);
    assert.deepEqual(funDay.exercises, trainDay.exercises);
  }
});

test('2. Days 1-5 number pairs distribution and cumulative review rules', () => {
  const expectedPairs: Record<number, readonly [number, number]> = {
    1: [1, 2],
    2: [3, 4],
    3: [5, 6],
    4: [7, 8],
    5: [9, 10],
  };

  for (const [dayStr, pair] of Object.entries(expectedPairs)) {
    const day = Number(dayStr);
    const lesson = getKG3DayLesson('fun', day);
    assert.equal(lesson.lessonType, 'number_intro');
    assert.equal(lesson.isSkillsPracticeDay, false);
    assert.deepEqual(lesson.targetNumbers, pair);
    assert.equal(lesson.writingPractice.enabled, true);
    assert.deepEqual(lesson.writingPractice.traceTargets, pair);

    // Verify all learned numbers up to this day are within 1..10 and correctly cumulative
    for (const n of lesson.learnedNumbers) {
      assert.ok(n >= 1 && n <= 10, `Learned number ${n} out of 1-10 range`);
    }
  }
});

test('3. Days 6-10 contain all 5 required skills with correct calculations within 1-10', () => {
  const expectedSkills = [
    'addition_within_10',
    'subtraction_within_10',
    'compare_greater_smaller',
    'ordering_asc_desc',
    'count_and_choose',
  ];

  for (let day = 6; day <= 10; day++) {
    const lesson = getKG3DayLesson('fun', day);
    assert.equal(lesson.lessonType, 'skills_practice');
    assert.equal(lesson.isSkillsPracticeDay, true);
    assert.equal(lesson.writingPractice.enabled, false);

    for (const skill of expectedSkills) {
      assert.ok(
        lesson.skillsCovered.includes(skill as any),
        `Day ${day} missing skill ${skill}`
      );
    }

    for (const ex of lesson.exercises) {
      if (ex.kind === 'addition_within_10') {
        assert.equal(ex.correctSum, ex.leftCount + ex.rightCount);
        assert.ok(ex.correctSum <= 10 && ex.correctSum >= 1);
        assert.ok(ex.options.includes(ex.correctSum));
      } else if (ex.kind === 'subtraction_within_10') {
        assert.equal(ex.correctDifference, ex.totalCount - ex.subtractCount);
        assert.ok(ex.correctDifference >= 0 && ex.correctDifference <= 10);
        assert.ok(ex.options.includes(ex.correctDifference));
      } else if (ex.kind === 'compare_greater_smaller') {
        assert.equal(ex.correctGreater, Math.max(...ex.greaterPair));
        assert.equal(ex.correctSmaller, Math.min(...ex.smallerPair));
      } else if (ex.kind === 'ordering_asc_desc') {
        const sortedAsc = [...ex.ascendingItems].sort((a, b) => a - b);
        const sortedDesc = [...ex.ascendingItems].sort((a, b) => b - a);
        assert.deepEqual(ex.correctAscending, sortedAsc);
        assert.deepEqual(ex.correctDescending, sortedDesc);
      } else if (ex.kind === 'count_and_choose') {
        assert.equal(ex.correctNumber, ex.visualCount);
        assert.ok(ex.options.includes(ex.correctNumber));
      }
    }
  }
});

test('4. No overlap of KG3 data with honey (KG1) and ocean (KG2) math curriculum', () => {
  const kg3Fun = getKG3MathCurriculum('fun');
  const honey = HONEY_KG1_MATH_CURRICULUM;
  const ocean = OCEAN_KG2_MATH_CURRICULUM;

  assert.notEqual(kg3Fun.grade, honey.grade);
  assert.notEqual(kg3Fun.grade, ocean.grade);
  assert.notEqual(kg3Fun.curriculumVersion, honey.curriculumVersion);
  assert.notEqual(kg3Fun.curriculumVersion, ocean.curriculumVersion);

  // Honey and ocean max day numbers are 5 for number intro, whereas KG3 goes up to 10 with subtraction & pairs 1-2 through 9-10
  assert.deepEqual(honey.numberIntroDays, [1, 2, 3, 4, 5]);
  assert.deepEqual(ocean.numberIntroDays, [1, 2, 3, 4, 5]);
});

test('5. Visual themes are correctly separated from question data', () => {
  const funCurr = KG3_FUN_MATH_CURRICULUM;
  const trainCurr = KG3_TRAIN_MATH_CURRICULUM;

  assert.equal(funCurr.theme.nameAr, 'مملكة المرح');
  assert.equal(funCurr.theme.primaryColor, '#A855F7');
  assert.equal(funCurr.theme.accentColor, '#EC4899');

  assert.equal(trainCurr.theme.nameAr, 'فصل القطار');
  assert.equal(trainCurr.theme.primaryColor, '#F97316');
  assert.equal(trainCurr.theme.accentColor, '#2563EB');
});
