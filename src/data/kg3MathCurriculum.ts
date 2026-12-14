import type { ClassroomId } from '../types/academy';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;

function toArabicNumeral(n: number): string {
  return String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

export type KG3MathExerciseKind =
  | 'count_and_choose'
  | 'choose_target_number'
  | 'addition_within_10'
  | 'subtraction_within_10'
  | 'compare_greater_smaller'
  | 'ordering_asc_desc';

export interface KG3CountChooseExercise {
  id: string;
  kind: 'count_and_choose';
  promptAr: string;
  visualCount: number;
  options: readonly number[];
  correctNumber: number;
}

export interface KG3ChooseTargetNumberExercise {
  id: string;
  kind: 'choose_target_number';
  promptAr: string;
  targetNumber: number;
  options: readonly number[];
  correctNumber: number;
}

export interface KG3AdditionExercise {
  id: string;
  kind: 'addition_within_10';
  promptAr: string;
  leftCount: number;
  rightCount: number;
  options: readonly number[];
  correctSum: number;
}

export interface KG3SubtractionExercise {
  id: string;
  kind: 'subtraction_within_10';
  promptAr: string;
  totalCount: number;
  subtractCount: number;
  options: readonly number[];
  correctDifference: number;
}

export interface KG3CompareExercise {
  id: string;
  kind: 'compare_greater_smaller';
  promptGreaterAr: string;
  promptSmallerAr: string;
  greaterPair: readonly [number, number];
  smallerPair: readonly [number, number];
  correctGreater: number;
  correctSmaller: number;
}

export interface KG3OrderingExercise {
  id: string;
  kind: 'ordering_asc_desc';
  promptAscAr: string;
  promptDescAr: string;
  ascendingItems: readonly number[];
  descendingItems: readonly number[];
  correctAscending: readonly number[];
  correctDescending: readonly number[];
}

export type KG3MathExercise =
  | KG3CountChooseExercise
  | KG3ChooseTargetNumberExercise
  | KG3AdditionExercise
  | KG3SubtractionExercise
  | KG3CompareExercise
  | KG3OrderingExercise;

export interface KG3DayLesson {
  day: number;
  classroomId: 'fun' | 'train';
  grade: 'KG3';
  lessonType: 'number_intro' | 'skills_practice';
  isSkillsPracticeDay: boolean;
  titleAr: string;
  subtitleAr: string;
  targetNumbers?: readonly number[];
  learnedNumbers: readonly number[];
  writingPractice: {
    enabled: boolean;
    traceTargets: readonly number[];
  };
  skillsCovered: readonly KG3MathExerciseKind[];
  exercises: readonly KG3MathExercise[];
}

export interface KG3ClassroomCurriculum {
  classroomId: 'fun' | 'train';
  grade: 'KG3';
  curriculumVersion: 'kg3_math_v1';
  isCustomClassroomCurriculum: boolean;
  totalDays: number;
  numberIntroDays: readonly number[];
  skillsPracticeDays: readonly number[];
  days: Record<number, KG3DayLesson>;
  theme: {
    nameAr: string;
    primaryColor: string;
    accentColor: string;
  };
}

interface NumberPairIntroSpec {
  day: number;
  targetNumbers: readonly [number, number];
  titleAr: string;
  subtitleAr: string;
  learnedNumbers: readonly number[];
  exercises: readonly KG3MathExercise[];
}

interface SkillsPracticeSpec {
  day: number;
  titleAr: string;
  subtitleAr: string;
  addition: { leftCount: number; rightCount: number; options: readonly number[] };
  subtraction: { totalCount: number; subtractCount: number; options: readonly number[] };
  compare: { greaterPair: readonly [number, number]; smallerPair: readonly [number, number] };
  ordering: { ascendingItems: readonly number[]; descendingItems: readonly number[] };
  counting: { visualCount: number; options: readonly number[] };
}

const NUMBER_PAIR_INTRO_SPECS: readonly NumberPairIntroSpec[] = [
  {
    day: 1,
    targetNumbers: [1, 2],
    titleAr: 'الرقمان ١ و٢ — العد والكتابة',
    subtitleAr: 'نتعلّم الرقمين ١ و٢ مع العدّ والاختيار والتدريب التراكمي ضمن نطاق 1–10',
    learnedNumbers: [1, 2],
    exercises: [
      {
        id: 'kg3_day1_count_1',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر في الصندوق واختر الرقم الصحيح (١ أو ٢):',
        visualCount: 1,
        options: [1, 2],
        correctNumber: 1,
      },
      {
        id: 'kg3_day1_count_2',
        kind: 'count_and_choose',
        promptAr: 'كم عنصرًا في المجموعة؟',
        visualCount: 2,
        options: [1, 2],
        correctNumber: 2,
      },
      {
        id: 'kg3_day1_choose_target',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (٢):',
        targetNumber: 2,
        options: [1, 2],
        correctNumber: 2,
      },
    ],
  },
  {
    day: 2,
    targetNumbers: [3, 4],
    titleAr: 'الرقمان ٣ و٤ — المراجعة التراكمية',
    subtitleAr: 'نتعلّم الرقمين ٣ و٤ مع مراجعة الأرقام السابقة (١، ٢)',
    learnedNumbers: [1, 2, 3, 4],
    exercises: [
      {
        id: 'kg3_day2_count_3',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر واختر الرقم المطابق:',
        visualCount: 3,
        options: [1, 2, 3, 4],
        correctNumber: 3,
      },
      {
        id: 'kg3_day2_count_4',
        kind: 'count_and_choose',
        promptAr: 'كم عنصرًا تراه في الصورة؟',
        visualCount: 4,
        options: [2, 3, 4],
        correctNumber: 4,
      },
      {
        id: 'kg3_day2_choose_target',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (٣):',
        targetNumber: 3,
        options: [1, 2, 3, 4],
        correctNumber: 3,
      },
    ],
  },
  {
    day: 3,
    targetNumbers: [5, 6],
    titleAr: 'الرقمان ٥ و٦ — العد والتنظيم',
    subtitleAr: 'نتعلّم الرقمين ٥ و٦ مع مراجعة تراكمية للأرقام ١ إلى ٦',
    learnedNumbers: [1, 2, 3, 4, 5, 6],
    exercises: [
      {
        id: 'kg3_day3_count_5',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر الخمسة واختر الرقم الصحيح:',
        visualCount: 5,
        options: [3, 4, 5, 6],
        correctNumber: 5,
      },
      {
        id: 'kg3_day3_count_6',
        kind: 'count_and_choose',
        promptAr: 'عدّ المجموعة التالية من الأرقام:',
        visualCount: 6,
        options: [4, 5, 6],
        correctNumber: 6,
      },
      {
        id: 'kg3_day3_choose_target',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (٦):',
        targetNumber: 6,
        options: [2, 4, 6],
        correctNumber: 6,
      },
    ],
  },
  {
    day: 4,
    targetNumbers: [7, 8],
    titleAr: 'الرقمان ٧ و٨ — التحدي التراكمي',
    subtitleAr: 'نتعلّم الرقمين ٧ و٨ مع تدريبات شاملة على الأرقام ١ إلى ٨',
    learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8],
    exercises: [
      {
        id: 'kg3_day4_count_7',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر ثم اختر الرقم الصحيح:',
        visualCount: 7,
        options: [5, 6, 7, 8],
        correctNumber: 7,
      },
      {
        id: 'kg3_day4_count_8',
        kind: 'count_and_choose',
        promptAr: 'كم عنصرًا في هذه المجموعة؟',
        visualCount: 8,
        options: [6, 7, 8],
        correctNumber: 8,
      },
      {
        id: 'kg3_day4_choose_target',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (٧):',
        targetNumber: 7,
        options: [3, 5, 7, 8],
        correctNumber: 7,
      },
    ],
  },
  {
    day: 5,
    targetNumbers: [9, 10],
    titleAr: 'الرقمان ٩ و١٠ — اكتمال العقد الأول',
    subtitleAr: 'نتعلّم الرقمين ٩ و١٠ مع مراجعة كاملة للأرقام من ١ إلى ١٠',
    learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    exercises: [
      {
        id: 'kg3_day5_count_9',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر التسعة واختر الرقم الصحيح:',
        visualCount: 9,
        options: [7, 8, 9, 10],
        correctNumber: 9,
      },
      {
        id: 'kg3_day5_count_10',
        kind: 'count_and_choose',
        promptAr: 'عدّ العناصر العشرة واختر الرقم الصحيح:',
        visualCount: 10,
        options: [8, 9, 10],
        correctNumber: 10,
      },
      {
        id: 'kg3_day5_choose_target',
        kind: 'choose_target_number',
        promptAr: 'اختر بطاقة الرقم (١٠):',
        targetNumber: 10,
        options: [5, 8, 10],
        correctNumber: 10,
      },
    ],
  },
];

const SKILLS_PRACTICE_SPECS: readonly SkillsPracticeSpec[] = [
  {
    day: 6,
    titleAr: 'مهارات الأرقام الخمسة — اليوم السادس',
    subtitleAr: 'تدريبات شاملة: الجمع، الطرح، الأكبر والأصغر، الترتيب، والعد ضمن 1–10',
    addition: { leftCount: 3, rightCount: 2, options: [4, 5, 6] },
    subtraction: { totalCount: 6, subtractCount: 2, options: [3, 4, 5] },
    compare: { greaterPair: [4, 8], smallerPair: [3, 7] },
    ordering: { ascendingItems: [2, 5, 9], descendingItems: [9, 5, 2] },
    counting: { visualCount: 5, options: [3, 5, 7] },
  },
  {
    day: 7,
    titleAr: 'مهارات الأرقام الخمسة — اليوم السابع',
    subtitleAr: 'تدريبات شاملة: الجمع، الطرح، الأكبر والأصغر، الترتيب، والعد ضمن 1–10',
    addition: { leftCount: 4, rightCount: 3, options: [6, 7, 8] },
    subtraction: { totalCount: 8, subtractCount: 3, options: [4, 5, 6] },
    compare: { greaterPair: [7, 3], smallerPair: [4, 9] },
    ordering: { ascendingItems: [1, 4, 8], descendingItems: [8, 4, 1] },
    counting: { visualCount: 7, options: [5, 7, 9] },
  },
  {
    day: 8,
    titleAr: 'مهارات الأرقام الخمسة — اليوم الثامن',
    subtitleAr: 'تدريبات شاملة: الجمع، الطرح، الأكبر والأصغر، الترتيب، والعد ضمن 1–10',
    addition: { leftCount: 5, rightCount: 4, options: [7, 8, 9] },
    subtraction: { totalCount: 9, subtractCount: 4, options: [4, 5, 6] },
    compare: { greaterPair: [6, 10], smallerPair: [2, 8] },
    ordering: { ascendingItems: [3, 6, 10], descendingItems: [10, 6, 3] },
    counting: { visualCount: 8, options: [6, 8, 10] },
  },
  {
    day: 9,
    titleAr: 'مهارات الأرقام الخمسة — اليوم التاسع',
    subtitleAr: 'تدريبات شاملة: الجمع، الطرح، الأكبر والأصغر، الترتيب، والعد ضمن 1–10',
    addition: { leftCount: 6, rightCount: 3, options: [8, 9, 10] },
    subtraction: { totalCount: 10, subtractCount: 5, options: [4, 5, 6] },
    compare: { greaterPair: [9, 5], smallerPair: [1, 7] },
    ordering: { ascendingItems: [2, 7, 10], descendingItems: [10, 7, 2] },
    counting: { visualCount: 9, options: [7, 9, 10] },
  },
  {
    day: 10,
    titleAr: 'مهارات الأرقام الخمسة — التحدي الختامي',
    subtitleAr: 'تدريبات شاملة: الجمع، الطرح، الأكبر والأصغر، الترتيب، والعد ضمن 1–10',
    addition: { leftCount: 5, rightCount: 5, options: [8, 9, 10] },
    subtraction: { totalCount: 10, subtractCount: 3, options: [6, 7, 8] },
    compare: { greaterPair: [8, 4], smallerPair: [3, 9] },
    ordering: { ascendingItems: [1, 5, 10], descendingItems: [10, 5, 1] },
    counting: { visualCount: 10, options: [8, 9, 10] },
  },
];

function buildSkillsExercisesForKG3(spec: SkillsPracticeSpec): KG3MathExercise[] {
  const sum = spec.addition.leftCount + spec.addition.rightCount;
  const diff = spec.subtraction.totalCount - spec.subtraction.subtractCount;
  const [gA, gB] = spec.compare.greaterPair;
  const [sA, sB] = spec.compare.smallerPair;

  return [
    {
      id: `kg3_day${spec.day}_addition`,
      kind: 'addition_within_10',
      promptAr: `أوجد ناتج الجمع: ${toArabicNumeral(spec.addition.leftCount)} + ${toArabicNumeral(spec.addition.rightCount)} = ؟`,
      leftCount: spec.addition.leftCount,
      rightCount: spec.addition.rightCount,
      options: [...spec.addition.options],
      correctSum: sum,
    },
    {
      id: `kg3_day${spec.day}_subtraction`,
      kind: 'subtraction_within_10',
      promptAr: `أوجد ناتج الطرح: ${toArabicNumeral(spec.subtraction.totalCount)} - ${toArabicNumeral(spec.subtraction.subtractCount)} = ؟`,
      totalCount: spec.subtraction.totalCount,
      subtractCount: spec.subtraction.subtractCount,
      options: [...spec.subtraction.options],
      correctDifference: diff,
    },
    {
      id: `kg3_day${spec.day}_compare`,
      kind: 'compare_greater_smaller',
      promptGreaterAr: `اختر العدد الأكبر بين ${toArabicNumeral(gA)} و ${toArabicNumeral(gB)}:`,
      promptSmallerAr: `اختر العدد الأصغر بين ${toArabicNumeral(sA)} و ${toArabicNumeral(sB)}:`,
      greaterPair: [gA, gB],
      smallerPair: [sA, sB],
      correctGreater: Math.max(gA, gB),
      correctSmaller: Math.min(sA, sB),
    },
    {
      id: `kg3_day${spec.day}_ordering`,
      kind: 'ordering_asc_desc',
      promptAscAr: 'رتّب الأعداد تصاعديًا (من الأصغر إلى الأكبر):',
      promptDescAr: 'رتّب الأعداد تنازليًا (من الأكبر إلى الأصغر):',
      ascendingItems: [...spec.ordering.ascendingItems],
      descendingItems: [...spec.ordering.descendingItems],
      correctAscending: [...spec.ordering.ascendingItems].sort((a, b) => a - b),
      correctDescending: [...spec.ordering.descendingItems].sort((a, b) => b - a),
    },
    {
      id: `kg3_day${spec.day}_counting`,
      kind: 'count_and_choose',
      promptAr: 'عدّ العناصر التالية بدقة واختر الرقم الصحيح:',
      visualCount: spec.counting.visualCount,
      options: [...spec.counting.options],
      correctNumber: spec.counting.visualCount,
    },
  ];
}

export function createKG3MathCurriculum(classroomId: 'fun' | 'train'): KG3ClassroomCurriculum {
  const days: Record<number, KG3DayLesson> = {};

  for (const spec of NUMBER_PAIR_INTRO_SPECS) {
    const skillsCovered = Array.from(
      new Set<KG3MathExerciseKind>(spec.exercises.map((e) => e.kind))
    );
    days[spec.day] = {
      day: spec.day,
      classroomId,
      grade: 'KG3',
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      titleAr: spec.titleAr,
      subtitleAr: spec.subtitleAr,
      targetNumbers: [...spec.targetNumbers],
      learnedNumbers: [...spec.learnedNumbers],
      writingPractice: {
        enabled: true,
        traceTargets: [...spec.targetNumbers],
      },
      skillsCovered,
      exercises: spec.exercises.map((e) => ({ ...e })),
    };
  }

  for (const spec of SKILLS_PRACTICE_SPECS) {
    const exercises = buildSkillsExercisesForKG3(spec);
    days[spec.day] = {
      day: spec.day,
      classroomId,
      grade: 'KG3',
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      titleAr: spec.titleAr,
      subtitleAr: spec.subtitleAr,
      learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      writingPractice: {
        enabled: false,
        traceTargets: [],
      },
      skillsCovered: [
        'addition_within_10',
        'subtraction_within_10',
        'compare_greater_smaller',
        'ordering_asc_desc',
        'count_and_choose',
      ],
      exercises,
    };
  }

  const theme =
    classroomId === 'fun'
      ? {
          nameAr: 'مملكة المرح',
          primaryColor: '#A855F7',
          accentColor: '#EC4899',
        }
      : {
          nameAr: 'فصل القطار',
          primaryColor: '#F97316',
          accentColor: '#2563EB',
        };

  return {
    classroomId,
    grade: 'KG3',
    curriculumVersion: 'kg3_math_v1',
    isCustomClassroomCurriculum: true,
    totalDays: 10,
    numberIntroDays: [1, 2, 3, 4, 5],
    skillsPracticeDays: [6, 7, 8, 9, 10],
    days,
    theme,
  };
}

export const KG3_FUN_MATH_CURRICULUM: KG3ClassroomCurriculum =
  createKG3MathCurriculum('fun');

export const KG3_TRAIN_MATH_CURRICULUM: KG3ClassroomCurriculum =
  createKG3MathCurriculum('train');

export const CUSTOM_KG3_MATH_CURRICULA: Record<'fun' | 'train', KG3ClassroomCurriculum> = {
  fun: KG3_FUN_MATH_CURRICULUM,
  train: KG3_TRAIN_MATH_CURRICULUM,
};

export function getKG3MathCurriculum(classroomId: 'fun' | 'train'): KG3ClassroomCurriculum {
  if (classroomId !== 'fun' && classroomId !== 'train') {
    throw new Error(`Invalid KG3 classroomId: "${classroomId}". Must be "fun" or "train".`);
  }
  return CUSTOM_KG3_MATH_CURRICULA[classroomId];
}

export function getKG3DayLesson(classroomId: 'fun' | 'train', dayNum: number): KG3DayLesson {
  const curriculum = getKG3MathCurriculum(classroomId);
  const clamped = Math.max(1, Math.min(curriculum.totalDays, Math.round(dayNum || 1)));
  return curriculum.days[clamped] ?? curriculum.days[1];
}

export function getKG3CurriculumForClassroom(classroomId: ClassroomId): KG3ClassroomCurriculum | null {
  if (classroomId === 'fun' || classroomId === 'train') {
    return getKG3MathCurriculum(classroomId);
  }
  return null;
}
