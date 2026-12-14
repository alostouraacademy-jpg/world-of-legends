import type {
  ClassroomEnglishDayLesson,
  ClassroomId,
  DayCurriculum,
  EnglishClassroomCurriculum,
  EnglishInteractiveExercise,
  EnglishWordItem,
} from '../types/academy';

export interface EnglishReviewDayTemplatePlan {
  day: number;
  titleAr: string;
  subtitleAr: string;
  scopeLetters: readonly string[];
  focusWordLetter: string;
  caseCheck: {
    letter: string;
    expectedCase: 'capital' | 'small';
  };
}

export interface ClassroomEnglishCurriculumTemplateConfig {
  classroomId: ClassroomId;
  grade: string;
  curriculumVersion: string;
  items: readonly EnglishWordItem[];
  reviewPlans: readonly EnglishReviewDayTemplatePlan[];
  totalDays?: number;
}

function toAudioSlug(text: string): string {
  return text.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
}

function buildCaseChoicesForLetter(
  targetItem: EnglishWordItem,
  priorItems: readonly EnglishWordItem[]
): string[] {
  const choices = [targetItem.letter, targetItem.lowercase];
  if (priorItems.length > 0) {
    const prev = priorItems[priorItems.length - 1];
    choices.push(prev.letter, prev.lowercase);
  }
  return Array.from(new Set(choices));
}

function buildWordOptionsForTarget(
  targetItem: EnglishWordItem,
  scopeItems: readonly EnglishWordItem[],
  maxOptions = 4
) {
  const others = scopeItems.filter((item) => item.letter !== targetItem.letter);
  // Deterministic selection prioritizing most recently taught letters + Day 1 anchor
  const selectedOthers: EnglishWordItem[] = [];
  for (let i = others.length - 1; i >= 0 && selectedOthers.length < maxOptions - 1; i--) {
    selectedOthers.push(others[i]);
  }
  const combined = [targetItem, ...selectedOthers];
  return combined.map((item) => ({
    letter: item.letter,
    lowercase: item.lowercase,
    word: item.word,
    arabicMeaning: item.arabicMeaning,
    imageUrl: item.imageUrl,
  }));
}

/**
 * Reusable classroom English curriculum builder.
 * Supports any number of new letters followed by cumulative review days,
 * enabling honey (KG1: 7 letters A-G + 3 reviews) and future classrooms
 * like ocean (KG2) with different words and letter counts.
 */
export function createClassroomEnglishCurriculum(
  config: ClassroomEnglishCurriculumTemplateConfig
): EnglishClassroomCurriculum {
  const totalDays = config.totalDays ?? 10;
  const items = config.items.map((item) => ({ ...item }));
  const days: Record<number, ClassroomEnglishDayLesson> = {};
  const reviewDays: number[] = [];

  for (let idx = 0; idx < items.length; idx++) {
    const day = idx + 1;
    const targetItem = items[idx];
    const previousItems = items.slice(0, idx);
    const activeItems = items.slice(0, idx + 1);
    const exercises: EnglishInteractiveExercise[] = [];

    if (previousItems.length === 0) {
      // Lesson 1: single introduced letter (A/a — Apple), no unlearned letters
      exercises.push({
        id: `day${day}_distinguish_case`,
        kind: 'distinguish_case',
        promptAr: `اختر الحرف الصغير للحرف (${targetItem.letter})`,
        targetLetter: targetItem.letter,
        expectedCase: 'small',
        caseChoices: [targetItem.letter, targetItem.lowercase],
        correctChar: targetItem.lowercase,
      });
      exercises.push({
        id: `day${day}_pick_word`,
        kind: 'pick_word_by_letter',
        promptAr: `اختر الكلمة التي تبدأ بالحرف (${targetItem.letter})`,
        targetLetter: targetItem.letter,
        wordOptions: buildWordOptionsForTarget(targetItem, activeItems),
        correctWord: targetItem.word,
      });
    } else {
      // Lessons 2+: gradually integrate previously learned letters
      const matchWindow = activeItems.slice(Math.max(0, activeItems.length - 3));
      const expectedCase: 'capital' | 'small' = day % 2 === 0 ? 'small' : 'capital';
      const correctChar =
        expectedCase === 'small' ? targetItem.lowercase : targetItem.letter;

      exercises.push({
        id: `day${day}_match_case`,
        kind: 'match_uppercase_lowercase',
        promptAr: 'صِل كل حرف كبير بالحرف الصغير المناسب له:',
        targetLetter: targetItem.letter,
        matchPairs: matchWindow.map((item) => ({
          uppercase: item.letter,
          lowercase: item.lowercase,
        })),
      });

      exercises.push({
        id: `day${day}_pick_word`,
        kind: 'pick_word_by_letter',
        promptAr: `اختر الكلمة التي تبدأ بالحرف (${targetItem.letter}):`,
        targetLetter: targetItem.letter,
        wordOptions: buildWordOptionsForTarget(targetItem, activeItems),
        correctWord: targetItem.word,
      });

      exercises.push({
        id: `day${day}_distinguish_case`,
        kind: 'distinguish_case',
        promptAr:
          expectedCase === 'small'
            ? `ميّز الحرف الصغير (Small) للحرف (${targetItem.letter}):`
            : `ميّز الحرف الكبير (Capital) للحرف (${targetItem.letter}):`,
        targetLetter: targetItem.letter,
        expectedCase,
        caseChoices: buildCaseChoicesForLetter(targetItem, previousItems),
        correctChar,
      });
    }

    days[day] = {
      day,
      classroomId: config.classroomId,
      grade: config.grade,
      lessonType: 'new_letter',
      isReviewDay: false,
      titleAr: `حرف ${targetItem.letter} / ${targetItem.lowercase} — ${targetItem.word}`,
      subtitleAr: `${targetItem.arabicMeaning} · تدريب الحرفين الكبير والصغير`,
      targetItem,
      previousItems,
      activeItems,
      writingPractice: {
        enabled: true,
        uppercaseTargets: [targetItem.letter],
        lowercaseTargets: [targetItem.lowercase],
      },
      audioKeys: {
        letterAudioKey: `${config.classroomId}_${config.grade.toLowerCase()}_letter_${toAudioSlug(targetItem.letter)}`,
        wordAudioKey: `${config.classroomId}_${config.grade.toLowerCase()}_word_${toAudioSlug(targetItem.word)}`,
      },
      exercises,
    };
  }

  for (const plan of config.reviewPlans) {
    reviewDays.push(plan.day);
    const scopeSet = new Set(plan.scopeLetters);
    const activeItems = items.filter((item) => scopeSet.has(item.letter));
    const focusWordItem =
      activeItems.find((item) => item.letter === plan.focusWordLetter) ?? activeItems[0];
    const caseItem =
      activeItems.find((item) => item.letter === plan.caseCheck.letter) ?? activeItems[0];
    const priorForCase = activeItems.filter((item) => item.letter !== caseItem.letter);

    const exercises: EnglishInteractiveExercise[] = [
      {
        id: `day${plan.day}_match_case`,
        kind: 'match_uppercase_lowercase',
        promptAr: 'مراجعة التوصيل: صِل الحروف الكبيرة بالحروف الصغيرة المناسبة:',
        targetLetter: focusWordItem.letter,
        matchPairs: activeItems.map((item) => ({
          uppercase: item.letter,
          lowercase: item.lowercase,
        })),
      },
      {
        id: `day${plan.day}_pick_word`,
        kind: 'pick_word_by_letter',
        promptAr: `اختر الكلمة التي تبدأ بالحرف (${focusWordItem.letter}):`,
        targetLetter: focusWordItem.letter,
        wordOptions: buildWordOptionsForTarget(focusWordItem, activeItems, activeItems.length),
        correctWord: focusWordItem.word,
      },
      {
        id: `day${plan.day}_distinguish_case`,
        kind: 'distinguish_case',
        promptAr:
          plan.caseCheck.expectedCase === 'small'
            ? `مراجعة: اختر الحرف الصغير (Small) للحرف (${caseItem.letter}):`
            : `مراجعة: اختر الحرف الكبير (Capital) للحرف (${caseItem.letter}):`,
        targetLetter: caseItem.letter,
        expectedCase: plan.caseCheck.expectedCase,
        caseChoices: buildCaseChoicesForLetter(caseItem, priorForCase),
        correctChar:
          plan.caseCheck.expectedCase === 'small'
            ? caseItem.lowercase
            : caseItem.letter,
      },
    ];

    days[plan.day] = {
      day: plan.day,
      classroomId: config.classroomId,
      grade: config.grade,
      lessonType: 'review',
      isReviewDay: true,
      titleAr: plan.titleAr,
      subtitleAr: plan.subtitleAr,
      targetItem: undefined,
      previousItems: activeItems,
      activeItems,
      writingPractice: {
        enabled: true,
        uppercaseTargets: activeItems.map((i) => i.letter),
        lowercaseTargets: activeItems.map((i) => i.lowercase),
      },
      audioKeys: {
        letterAudioKey: `${config.classroomId}_${config.grade.toLowerCase()}_review_day${plan.day}_letters`,
        wordAudioKey: `${config.classroomId}_${config.grade.toLowerCase()}_review_day${plan.day}_words`,
      },
      exercises,
    };
  }

  return {
    classroomId: config.classroomId,
    grade: config.grade,
    curriculumVersion: config.curriculumVersion,
    isCustomClassroomCurriculum: true,
    totalNewLetters: items.length,
    totalDays,
    reviewDays: reviewDays.sort((a, b) => a - b),
    items,
    days,
  };
}

/**
 * Approved KG1 English curriculum for classroom "honey" (فصل العسل).
 * Days 1-7: A/a Apple .. G/g Goat
 * Days 8-10: Cumulative comprehensive reviews covering A-G only (no new letters).
 */
export const HONEY_KG1_ENGLISH_ITEMS: readonly EnglishWordItem[] = [
  {
    letter: 'A',
    lowercase: 'a',
    word: 'Apple',
    arabicMeaning: 'تفاحة',
    imageUrl: '/assets/english/honey/apple.svg',
    imageAlt: 'Apple - تفاحة',
    isTemporaryAsset: true,
    emoji: '🍎',
  },
  {
    letter: 'B',
    lowercase: 'b',
    word: 'Banana',
    arabicMeaning: 'موزة',
    imageUrl: '/assets/english/honey/banana.svg',
    imageAlt: 'Banana - موزة',
    isTemporaryAsset: true,
    emoji: '🍌',
  },
  {
    letter: 'C',
    lowercase: 'c',
    word: 'Cat',
    arabicMeaning: 'قطة',
    imageUrl: '/assets/english/honey/cat.svg',
    imageAlt: 'Cat - قطة',
    isTemporaryAsset: true,
    emoji: '🐱',
  },
  {
    letter: 'D',
    lowercase: 'd',
    word: 'Dog',
    arabicMeaning: 'كلب',
    imageUrl: '/assets/english/honey/dog.svg',
    imageAlt: 'Dog - كلب',
    isTemporaryAsset: true,
    emoji: '🐶',
  },
  {
    letter: 'E',
    lowercase: 'e',
    word: 'Ear',
    arabicMeaning: 'أذن',
    imageUrl: '/assets/english/honey/ear.svg',
    imageAlt: 'Ear - أذن',
    isTemporaryAsset: true,
    emoji: '👂',
  },
  {
    letter: 'F',
    lowercase: 'f',
    word: 'Fan',
    arabicMeaning: 'مروحة',
    imageUrl: '/assets/english/honey/fan.svg',
    imageAlt: 'Fan - مروحة',
    isTemporaryAsset: true,
    emoji: '🌀',
  },
  {
    letter: 'G',
    lowercase: 'g',
    word: 'Goat',
    arabicMeaning: 'ماعز',
    imageUrl: '/assets/english/honey/goat.svg',
    imageAlt: 'Goat - ماعز',
    isTemporaryAsset: true,
    emoji: '🐐',
  },
];

export const HONEY_KG1_ENGLISH_CURRICULUM: EnglishClassroomCurriculum =
  createClassroomEnglishCurriculum({
    classroomId: 'honey',
    grade: 'KG1',
    curriculumVersion: 'honey_kg1_v1',
    items: HONEY_KG1_ENGLISH_ITEMS,
    totalDays: 10,
    reviewPlans: [
      {
        day: 8,
        titleAr: 'مراجعة شاملة (١): الحروف A – D',
        subtitleAr: 'مراجعة الحروف والكلمات (Apple, Banana, Cat, Dog) دون حروف جديدة',
        scopeLetters: ['A', 'B', 'C', 'D'],
        focusWordLetter: 'B',
        caseCheck: { letter: 'D', expectedCase: 'small' },
      },
      {
        day: 9,
        titleAr: 'مراجعة شاملة (٢): الحروف E – G',
        subtitleAr: 'مراجعة الحروف والكلمات (Ear, Fan, Goat) دون حروف جديدة',
        scopeLetters: ['E', 'F', 'G'],
        focusWordLetter: 'F',
        caseCheck: { letter: 'G', expectedCase: 'capital' },
      },
      {
        day: 10,
        titleAr: 'المراجعة الختامية الشاملة: A – G',
        subtitleAr: 'تطبيق تراكمي على جميع الحروف السبعة (A–G) والكلمات المعتمدة',
        scopeLetters: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
        focusWordLetter: 'G',
        caseCheck: { letter: 'E', expectedCase: 'small' },
      },
    ],
  });

/**
 * Legacy adapter preserving untouched curricula for ocean (KG2), fun (KG3), and train (KG3)
 * until future phases introduce their classroom-specific modules.
 */
export function buildLegacyClassroomEnglishCurriculum(
  classroomId: ClassroomId,
  grade: string,
  legacyDays: readonly DayCurriculum[]
): EnglishClassroomCurriculum {
  const items: EnglishWordItem[] = legacyDays.map((d) => ({
    letter: d.english.letter,
    lowercase: d.english.letter.toLowerCase(),
    word: d.english.word,
    arabicMeaning: d.english.arabicMeaning,
    imageUrl: '',
    imageAlt: `${d.english.word} - ${d.english.arabicMeaning}`,
    isTemporaryAsset: false,
    emoji: d.english.emoji,
  }));

  const days: Record<number, ClassroomEnglishDayLesson> = {};

  for (let idx = 0; idx < legacyDays.length; idx++) {
    const legacy = legacyDays[idx];
    const item = items[idx];
    const previousItems = items.slice(0, idx);
    const activeItems = [item];

    days[legacy.day] = {
      day: legacy.day,
      classroomId,
      grade,
      lessonType: 'new_letter',
      isReviewDay: false,
      titleAr: `${legacy.english.letter} — ${legacy.english.word}`,
      subtitleAr: legacy.english.arabicMeaning,
      targetItem: item,
      previousItems,
      activeItems,
      writingPractice: {
        enabled: false,
        uppercaseTargets: [item.letter],
        lowercaseTargets: [item.lowercase],
      },
      audioKeys: {
        letterAudioKey: `legacy_day${legacy.day}_letter_${toAudioSlug(item.letter)}`,
        wordAudioKey: `legacy_day${legacy.day}_word_${toAudioSlug(item.word)}`,
      },
      exercises: [
        {
          id: `legacy_day${legacy.day}_pick`,
          kind: 'pick_word_by_letter',
          promptAr: `اختر البطاقة الصحيحة التي تبدأ بالحرف (${legacy.english.letter}):`,
          targetLetter: legacy.english.letter,
          wordOptions: legacy.english.options.map((opt) => ({
            letter: opt.letter,
            lowercase: opt.letter.toLowerCase(),
            word: opt.word,
            arabicMeaning:
              opt.letter === legacy.english.letter ? legacy.english.arabicMeaning : opt.word,
          })),
          correctWord: legacy.english.word,
        },
      ],
    };
  }

  return {
    classroomId,
    grade,
    curriculumVersion: 'legacy_v1',
    isCustomClassroomCurriculum: false,
    totalNewLetters: items.length,
    totalDays: legacyDays.length,
    reviewDays: [],
    items,
    days,
  };
}

/**
 * Registry of classroom-specific custom English curricula.
 * To enable ocean KG2 later, build its curriculum via createClassroomEnglishCurriculum
 * and register `ocean: OCEAN_KG2_ENGLISH_CURRICULUM` here.
 */
export const CUSTOM_ENGLISH_CURRICULA: Partial<
  Record<ClassroomId, EnglishClassroomCurriculum>
> = {
  honey: HONEY_KG1_ENGLISH_CURRICULUM,
};
