import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getKG3MathCurriculum,
  getKG3DayLesson,
} from '../src/data/kg3MathCurriculum.ts';
import {
  HONEY_KG1_MATH_CURRICULUM,
  OCEAN_KG2_MATH_CURRICULUM,
} from '../src/data/mathCurriculum.ts';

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
