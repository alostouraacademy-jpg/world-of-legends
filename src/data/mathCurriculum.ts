import type {
  ClassroomId,
  ClassroomMathDayLesson,
  DayCurriculum,
  MathClassroomCurriculum,
  MathInteractiveExercise,
  YoungMathExerciseKind,
} from '../types/academy';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;

function toArabicNumeral(n: number): string {
  return String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

export const YOUNG_LEARNERS_MATH_CLASSROOMS: readonly ClassroomId[] = [
  'honey',
  'ocean',
] as const;

export function isYoungLearnersMathClassroom(classroomId: ClassroomId): boolean {
  return classroomId === 'honey' || classroomId === 'ocean';
}

interface NumberIntroDaySpec {
  day: number;
  targetNumber: number;
  titleAr: string;
  subtitleAr: string;
  learnedNumbers: readonly number[];
  exercises: readonly MathInteractiveExercise[];
}

interface SkillsPracticeDaySpec {
  day: number;
  titleAr: string;
  subtitleAr: string;
  addition: {
    leftCount: number;
    rightCount: number;
    options: readonly number[];
  };
  compare: {
    greaterPair: readonly [number, number];
    smallerPair: readonly [number, number];
  };
  ordering: {
    ascendingItems: readonly number[];
    descendingItems: readonly number[];
  };
  prevNext: {
    prevTarget: number;
    nextTarget: number;
    prevOptions: readonly number[];
    nextOptions: readonly number[];
  };
}

const NUMBER_INTRO_SPECS: readonly NumberIntroDaySpec[] = [
  {
    day: 1,
    targetNumber: 1,
    titleAr: 'الرقم ١ — تعرّف وعدّ واكتب',
    subtitleAr: 'نتعلّم الرقم ١ (واحد) مع العدّ والاختيار والكتابة',
    learnedNumbers: [1],
    exercises: [
      {
        id: 'day1_count',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر في الصندوق واختر الرقم الصحيح:',
        visualCount: 1,
        options: [1],
        correctNumber: 1,
      },
      {
        id: 'day1_choose',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (١):',
        targetNumber: 1,
        options: [1],
        correctNumber: 1,
      },
    ],
  },
  {
    day: 2,
    targetNumber: 2,
    titleAr: 'الرقم ٢ — وتدريبات ١ و٢',
    subtitleAr: 'نتعلّم الرقم ٢ (اثنان) ونتدرّب على الرقمين ١ و٢',
    learnedNumbers: [1, 2],
    exercises: [
      {
        id: 'day2_count',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر ثم اختر الرقم الصحيح:',
        visualCount: 2,
        options: [1, 2],
        correctNumber: 2,
      },
      {
        id: 'day2_choose_prev',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (١) الذي تعلمناه سابقًا:',
        targetNumber: 1,
        options: [1, 2],
        correctNumber: 1,
      },
      {
        id: 'day2_count_prev',
        kind: 'count_and_choose',
        promptAr: 'كم عنصرًا يظهر في الصورة؟',
        visualCount: 1,
        options: [1, 2],
        correctNumber: 1,
      },
    ],
  },
  {
    day: 3,
    targetNumber: 3,
    titleAr: 'الرقم ٣ — وتدريبات ١ إلى ٣',
    subtitleAr: 'نتعلّم الرقم ٣ (ثلاثة) مع تدريبات تراكمية على الأرقام ١–٣',
    learnedNumbers: [1, 2, 3],
    exercises: [
      {
        id: 'day3_count',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر واختر الرقم المطابق:',
        visualCount: 3,
        options: [1, 2, 3],
        correctNumber: 3,
      },
      {
        id: 'day3_choose',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (٣):',
        targetNumber: 3,
        options: [1, 2, 3],
        correctNumber: 3,
      },
      {
        id: 'day3_count_prev',
        kind: 'count_and_choose',
        promptAr: 'عدّ المجموعة التالية من الأرقام السابقة:',
        visualCount: 2,
        options: [1, 2, 3],
        correctNumber: 2,
      },
    ],
  },
  {
    day: 4,
    targetNumber: 4,
    titleAr: 'الرقم ٤ — وتدريبات ١ إلى ٤',
    subtitleAr: 'نتعلّم الرقم ٤ (أربعة) مع تدريبات تراكمية على الأرقام ١–٤',
    learnedNumbers: [1, 2, 3, 4],
    exercises: [
      {
        id: 'day4_count',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر ثم اختر الرقم الصحيح:',
        visualCount: 4,
        options: [2, 3, 4],
        correctNumber: 4,
      },
      {
        id: 'day4_choose',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (٤):',
        targetNumber: 4,
        options: [1, 2, 3, 4],
        correctNumber: 4,
      },
      {
        id: 'day4_count_prev',
        kind: 'count_and_choose',
        promptAr: 'مراجعة سريعة: كم عدد العناصر هنا؟',
        visualCount: 3,
        options: [1, 3, 4],
        correctNumber: 3,
      },
    ],
  },
  {
    day: 5,
    targetNumber: 5,
    titleAr: 'الرقم ٥ — وتدريبات ١ إلى ٥',
    subtitleAr: 'نتعلّم الرقم ٥ (خمسة) مع تدريبات تراكمية على الأرقام ١–٥',
    learnedNumbers: [1, 2, 3, 4, 5],
    exercises: [
      {
        id: 'day5_count',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر الخمسة واختر الرقم الصحيح:',
        visualCount: 5,
        options: [3, 4, 5],
        correctNumber: 5,
      },
      {
        id: 'day5_choose',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (٥):',
        targetNumber: 5,
        options: [1, 2, 3, 4, 5],
        correctNumber: 5,
      },
      {
        id: 'day5_count_prev',
        kind: 'count_and_choose',
        promptAr: 'مراجعة الأرقام ١–٥: كم عدد العناصر في الصندوق؟',
        visualCount: 4,
        options: [2, 4, 5],
        correctNumber: 4,
      },
    ],
  },
];

const SKILLS_PRACTICE_SPECS: readonly SkillsPracticeDaySpec[] = [
  {
    day: 6,
    titleAr: 'مهارات الأرقام (١–٥) — اليوم السادس',
    subtitleAr: 'الجمع، الأكبر والأصغر، الترتيب التصاعدي والتنازلي، السابق واللاحق',
    addition: { leftCount: 1, rightCount: 1, options: [1, 2, 3] },
    compare: { greaterPair: [1, 3], smallerPair: [2, 4] },
    ordering: { ascendingItems: [2, 1, 3], descendingItems: [1, 3, 2] },
    prevNext: {
      prevTarget: 2,
      nextTarget: 2,
      prevOptions: [1, 2, 3],
      nextOptions: [1, 2, 3],
    },
  },
  {
    day: 7,
    titleAr: 'مهارات الأرقام (١–٥) — اليوم السابع',
    subtitleAr: 'الجمع، الأكبر والأصغر، الترتيب التصاعدي والتنازلي، السابق واللاحق',
    addition: { leftCount: 1, rightCount: 2, options: [2, 3, 4] },
    compare: { greaterPair: [2, 5], smallerPair: [1, 4] },
    ordering: { ascendingItems: [4, 1, 3], descendingItems: [1, 4, 2] },
    prevNext: {
      prevTarget: 3,
      nextTarget: 3,
      prevOptions: [1, 2, 4],
      nextOptions: [2, 4, 5],
    },
  },
  {
    day: 8,
    titleAr: 'مهارات الأرقام (١–٥) — اليوم الثامن',
    subtitleAr: 'الجمع، الأكبر والأصغر، الترتيب التصاعدي والتنازلي، السابق واللاحق',
    addition: { leftCount: 2, rightCount: 2, options: [3, 4, 5] },
    compare: { greaterPair: [4, 3], smallerPair: [5, 2] },
    ordering: { ascendingItems: [5, 2, 3], descendingItems: [2, 5, 3] },
    prevNext: {
      prevTarget: 4,
      nextTarget: 4,
      prevOptions: [2, 3, 5],
      nextOptions: [3, 4, 5],
    },
  },
  {
    day: 9,
    titleAr: 'مهارات الأرقام (١–٥) — اليوم التاسع',
    subtitleAr: 'الجمع، الأكبر والأصغر، الترتيب التصاعدي والتنازلي، السابق واللاحق',
    addition: { leftCount: 2, rightCount: 3, options: [3, 4, 5] },
    compare: { greaterPair: [1, 5], smallerPair: [3, 2] },
    ordering: { ascendingItems: [3, 5, 1], descendingItems: [1, 5, 4] },
    prevNext: {
      prevTarget: 5,
      nextTarget: 1,
      prevOptions: [3, 4, 5],
      nextOptions: [1, 2, 3],
    },
  },
  {
    day: 10,
    titleAr: 'مهارات الأرقام (١–٥) — التحدي الختامي',
    subtitleAr: 'تطبيق شامل للمهارات الأربع ضمن الأعداد ١ إلى ٥',
    addition: { leftCount: 4, rightCount: 1, options: [2, 4, 5] },
    compare: { greaterPair: [5, 4], smallerPair: [3, 1] },
    ordering: { ascendingItems: [4, 1, 5, 2], descendingItems: [2, 5, 1, 4] },
    prevNext: {
      prevTarget: 3,
      nextTarget: 4,
      prevOptions: [1, 2, 4],
      nextOptions: [3, 4, 5],
    },
  },
];

function buildSkillsExercisesForDay(
  spec: SkillsPracticeDaySpec
): MathInteractiveExercise[] {
  const sum = spec.addition.leftCount + spec.addition.rightCount;
  const [gA, gB] = spec.compare.greaterPair;
  const [sA, sB] = spec.compare.smallerPair;

  return [
    {
      id: `day${spec.day}_addition`,
      kind: 'addition_within_5',
      promptAr: `اجمع المجموعتين: كم ناتج ${toArabicNumeral(spec.addition.leftCount)} + ${toArabicNumeral(spec.addition.rightCount)} ؟`,
      leftCount: spec.addition.leftCount,
      rightCount: spec.addition.rightCount,
      options: [...spec.addition.options],
      correctSum: sum,
    },
    {
      id: `day${spec.day}_compare`,
      kind: 'compare_greater_smaller',
      promptGreaterAr: `اختر العدد الأكبر بين ${toArabicNumeral(gA)} و ${toArabicNumeral(gB)}:`,
      promptSmallerAr: `اختر العدد الأصغر بين ${toArabicNumeral(sA)} و ${toArabicNumeral(sB)}:`,
      greaterPair: [gA, gB],
      smallerPair: [sA, sB],
      correctGreater: Math.max(gA, gB),
      correctSmaller: Math.min(sA, sB),
    },
    {
      id: `day${spec.day}_ordering`,
      kind: 'ordering_asc_desc',
      promptAscAr: 'رتّب الأعداد ترتيبًا تصاعديًا (من الأصغر إلى الأكبر):',
      promptDescAr: 'رتّب الأعداد ترتيبًا تنازليًا (من الأكبر إلى الأصغر):',
      ascendingItems: [...spec.ordering.ascendingItems],
      descendingItems: [...spec.ordering.descendingItems],
      correctAscending: [...spec.ordering.ascendingItems].sort((a, b) => a - b),
      correctDescending: [...spec.ordering.descendingItems].sort((a, b) => b - a),
    },
    {
      id: `day${spec.day}_prev_next`,
      kind: 'prev_next_number',
      promptPrevAr: `ما العدد السابق للعدد (${toArabicNumeral(spec.prevNext.prevTarget)})؟`,
      promptNextAr: `ما العدد اللاحق للعدد (${toArabicNumeral(spec.prevNext.nextTarget)})؟`,
      prevTarget: spec.prevNext.prevTarget,
      nextTarget: spec.prevNext.nextTarget,
      prevOptions: [...spec.prevNext.prevOptions],
      nextOptions: [...spec.prevNext.nextOptions],
      correctPrevious: spec.prevNext.prevTarget - 1,
      correctNext: spec.prevNext.nextTarget + 1,
    },
  ];
}

/**
 * Single authoritative builder for young learners math (honey KG1 & ocean KG2).
 * Content, questions, activities, ordering, and grading are 100% identical across both classrooms;
 * only visual theming differs at render time.
 */
export function createYoungLearnersMathCurriculum(params: {
  classroomId: 'honey' | 'ocean';
  grade: string;
}): MathClassroomCurriculum {
  const days: Record<number, ClassroomMathDayLesson> = {};

  for (const spec of NUMBER_INTRO_SPECS) {
    const skillsCovered = Array.from(
      new Set<YoungMathExerciseKind>(spec.exercises.map((e) => e.kind))
    );
    days[spec.day] = {
      day: spec.day,
      classroomId: params.classroomId,
      grade: params.grade,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      titleAr: spec.titleAr,
      subtitleAr: spec.subtitleAr,
      targetNumber: spec.targetNumber,
      targetArabic: toArabicNumeral(spec.targetNumber),
      learnedNumbers: [...spec.learnedNumbers],
      visualCount: spec.targetNumber,
      writingPractice: {
        enabled: true,
        targetNumber: spec.targetNumber,
        targetArabic: toArabicNumeral(spec.targetNumber),
        traceTargets: [spec.targetNumber],
      },
      skillsCovered,
      exercises: spec.exercises.map((e) => ({ ...e })),
    };
  }

  for (const spec of SKILLS_PRACTICE_SPECS) {
    const exercises = buildSkillsExercisesForDay(spec);
    days[spec.day] = {
      day: spec.day,
      classroomId: params.classroomId,
      grade: params.grade,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      titleAr: spec.titleAr,
      subtitleAr: spec.subtitleAr,
      learnedNumbers: [1, 2, 3, 4, 5],
      writingPractice: {
        enabled: false,
        traceTargets: [],
      },
      skillsCovered: [
        'addition_within_5',
        'compare_greater_smaller',
        'ordering_asc_desc',
        'prev_next_number',
      ],
      exercises,
    };
  }

  return {
    classroomId: params.classroomId,
    grade: params.grade,
    curriculumVersion: 'young_math_v1',
    isCustomClassroomCurriculum: true,
    totalDays: 10,
    numberIntroDays: [1, 2, 3, 4, 5],
    skillsPracticeDays: [6, 7, 8, 9, 10],
    days,
  };
}

export const HONEY_KG1_MATH_CURRICULUM: MathClassroomCurriculum =
  createYoungLearnersMathCurriculum({
    classroomId: 'honey',
    grade: 'KG1',
  });

export const OCEAN_KG2_MATH_CURRICULUM: MathClassroomCurriculum =
  createYoungLearnersMathCurriculum({
    classroomId: 'ocean',
    grade: 'KG2',
  });

export const CUSTOM_MATH_CURRICULA: Partial<
  Record<ClassroomId, MathClassroomCurriculum>
> = {
  honey: HONEY_KG1_MATH_CURRICULUM,
  ocean: OCEAN_KG2_MATH_CURRICULUM,
};

/**
 * Legacy adapter preserving untouched math curriculum for KG3 classrooms ('fun', 'train').
 */
export function buildLegacyClassroomMathCurriculum(
  classroomId: ClassroomId,
  grade: string,
  legacyDays: readonly DayCurriculum[]
): MathClassroomCurriculum {
  const days: Record<number, ClassroomMathDayLesson> = {};

  for (const legacy of legacyDays) {
    const isAddition = legacy.math.visualCountB > 0 && !legacy.math.title.includes('المقارنة') && !legacy.math.title.includes('الأصغر') && !legacy.math.title.includes('الأكبر');
    days[legacy.day] = {
      day: legacy.day,
      classroomId,
      grade,
      lessonType: isAddition ? 'skills_practice' : 'number_intro',
      isSkillsPracticeDay: false,
      titleAr: legacy.math.title,
      subtitleAr: legacy.math.question,
      targetNumber: legacy.math.targetNumber,
      targetArabic: legacy.math.targetArabic,
      learnedNumbers: [1, 2, 3, 4, 5],
      visualCount: legacy.math.visualCountA,
      writingPractice: {
        enabled: false,
        traceTargets: [],
      },
      skillsCovered: ['count_and_choose'],
      exercises: [
        {
          id: `legacy_math_day${legacy.day}`,
          kind: 'count_and_choose',
          promptAr: legacy.math.question,
          visualCount: legacy.math.visualCountA,
          options: [...legacy.math.options],
          correctNumber: legacy.math.targetNumber,
        },
      ],
    };
  }

  return {
    classroomId,
    grade,
    curriculumVersion: 'legacy_v1',
    isCustomClassroomCurriculum: false,
    totalDays: legacyDays.length,
    numberIntroDays: [],
    skillsPracticeDays: [],
    days,
  };
}

let legacyDaysProvider: (() => readonly DayCurriculum[]) | null = null;
const LEGACY_MATH_CURRICULA_CACHE: Partial<
  Record<ClassroomId, MathClassroomCurriculum>
> = {};

export function registerLegacyMathDaysProvider(
  provider: () => readonly DayCurriculum[]
): void {
  legacyDaysProvider = provider;
}

export function getMathCurriculumForClassroom(
  classroomId: ClassroomId,
  legacyDays?: readonly DayCurriculum[]
): MathClassroomCurriculum {
  const custom = CUSTOM_MATH_CURRICULA[classroomId];
  if (custom) {
    return custom;
  }

  if (!legacyDays) {
    const cached = LEGACY_MATH_CURRICULA_CACHE[classroomId];
    if (cached) {
      return cached;
    }
  }

  const resolvedLegacy = legacyDays ?? legacyDaysProvider?.();
  if (!resolvedLegacy) {
    throw new Error(
      `Legacy math curriculum days are unavailable for classroom "${classroomId}". Import via src/data/academyData.ts or supply legacyDays.`
    );
  }

  const grade = classroomId === 'fun' || classroomId === 'train' ? 'KG3' : 'KG1';
  const built = buildLegacyClassroomMathCurriculum(
    classroomId,
    grade,
    resolvedLegacy
  );
  if (!legacyDays) {
    LEGACY_MATH_CURRICULA_CACHE[classroomId] = built;
  }
  return built;
}

export function getMathDayLesson(
  classroomId: ClassroomId,
  day: number,
  legacyDays?: readonly DayCurriculum[]
): ClassroomMathDayLesson {
  const curriculum = getMathCurriculumForClassroom(classroomId, legacyDays);
  const clampedDay = Math.max(
    1,
    Math.min(curriculum.totalDays, Math.round(day || 1))
  );
  return curriculum.days[clampedDay] ?? curriculum.days[1];
}
