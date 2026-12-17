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
 * Approved KG2 English curriculum for classroom "ocean" (فصل المحيط).
 * Letters A–O (15 letters, 19 approved words) distributed across Days 1–8
 * with cumulative reviews on Day 9 (A–G) and Day 10 (A–O).
 */
export const OCEAN_KG2_ENGLISH_ITEMS: readonly EnglishWordItem[] = [
  {
    letter: 'A',
    lowercase: 'a',
    word: 'Apple',
    arabicMeaning: 'تفاحة',
    imageUrl: '',
    imageAlt: 'Apple - تفاحة',
    isTemporaryAsset: false,
    emoji: '🍎',
    letterAudioKey: 'ocean_kg2_letter_a',
    letterNameAudioKey: 'ocean_kg2_letter_a_name',
    wordAudioKey: 'ocean_kg2_word_apple',
  },
  {
    letter: 'A',
    lowercase: 'a',
    word: 'Ant',
    arabicMeaning: 'نملة',
    imageUrl: '',
    imageAlt: 'Ant - نملة',
    isTemporaryAsset: false,
    emoji: '🐜',
    letterAudioKey: 'ocean_kg2_letter_a',
    letterNameAudioKey: 'ocean_kg2_letter_a_name',
    wordAudioKey: 'ocean_kg2_word_ant',
  },
  {
    letter: 'B',
    lowercase: 'b',
    word: 'Back',
    arabicMeaning: 'خلف',
    imageUrl: '',
    imageAlt: 'Back - خلف',
    isTemporaryAsset: false,
    emoji: '🔙',
    letterAudioKey: 'ocean_kg2_letter_b',
    letterNameAudioKey: 'ocean_kg2_letter_b_name',
    wordAudioKey: 'ocean_kg2_word_back',
  },
  {
    letter: 'B',
    lowercase: 'b',
    word: 'Bag',
    arabicMeaning: 'حقيبة',
    imageUrl: '',
    imageAlt: 'Bag - حقيبة',
    isTemporaryAsset: false,
    emoji: '🎒',
    letterAudioKey: 'ocean_kg2_letter_b',
    letterNameAudioKey: 'ocean_kg2_letter_b_name',
    wordAudioKey: 'ocean_kg2_word_bag',
  },
  {
    letter: 'C',
    lowercase: 'c',
    word: 'Cat',
    arabicMeaning: 'قطة',
    imageUrl: '',
    imageAlt: 'Cat - قطة',
    isTemporaryAsset: false,
    emoji: '🐱',
    letterAudioKey: 'ocean_kg2_letter_c',
    letterNameAudioKey: 'ocean_kg2_letter_c_name',
    wordAudioKey: 'ocean_kg2_word_cat',
  },
  {
    letter: 'C',
    lowercase: 'c',
    word: 'Car',
    arabicMeaning: 'سيارة',
    imageUrl: '',
    imageAlt: 'Car - سيارة',
    isTemporaryAsset: false,
    emoji: '🚗',
    letterAudioKey: 'ocean_kg2_letter_c',
    letterNameAudioKey: 'ocean_kg2_letter_c_name',
    wordAudioKey: 'ocean_kg2_word_car',
  },
  {
    letter: 'D',
    lowercase: 'd',
    word: 'Dog',
    arabicMeaning: 'كلب',
    imageUrl: '',
    imageAlt: 'Dog - كلب',
    isTemporaryAsset: false,
    emoji: '🐶',
    letterAudioKey: 'ocean_kg2_letter_d',
    letterNameAudioKey: 'ocean_kg2_letter_d_name',
    wordAudioKey: 'ocean_kg2_word_dog',
  },
  {
    letter: 'D',
    lowercase: 'd',
    word: 'Dad',
    arabicMeaning: 'أب',
    imageUrl: '',
    imageAlt: 'Dad - أب',
    isTemporaryAsset: false,
    emoji: '👨',
    letterAudioKey: 'ocean_kg2_letter_d',
    letterNameAudioKey: 'ocean_kg2_letter_d_name',
    wordAudioKey: 'ocean_kg2_word_dad',
  },
  {
    letter: 'E',
    lowercase: 'e',
    word: 'Egg',
    arabicMeaning: 'بيضة',
    imageUrl: '',
    imageAlt: 'Egg - بيضة',
    isTemporaryAsset: false,
    emoji: '🥚',
    letterAudioKey: 'ocean_kg2_letter_e',
    letterNameAudioKey: 'ocean_kg2_letter_e_name',
    wordAudioKey: 'ocean_kg2_word_egg',
  },
  {
    letter: 'F',
    lowercase: 'f',
    word: 'Fish',
    arabicMeaning: 'سمكة',
    imageUrl: '',
    imageAlt: 'Fish - سمكة',
    isTemporaryAsset: false,
    emoji: '🐟',
    letterAudioKey: 'ocean_kg2_letter_f',
    letterNameAudioKey: 'ocean_kg2_letter_f_name',
    wordAudioKey: 'ocean_kg2_word_fish',
  },
  {
    letter: 'G',
    lowercase: 'g',
    word: 'Goat',
    arabicMeaning: 'ماعز',
    imageUrl: '',
    imageAlt: 'Goat - ماعز',
    isTemporaryAsset: false,
    emoji: '🐐',
    letterAudioKey: 'ocean_kg2_letter_g',
    letterNameAudioKey: 'ocean_kg2_letter_g_name',
    wordAudioKey: 'ocean_kg2_word_goat',
  },
  {
    letter: 'H',
    lowercase: 'h',
    word: 'Hat',
    arabicMeaning: 'قبعة',
    imageUrl: '',
    imageAlt: 'Hat - قبعة',
    isTemporaryAsset: false,
    emoji: '👒',
    letterAudioKey: 'ocean_kg2_letter_h',
    letterNameAudioKey: 'ocean_kg2_letter_h_name',
    wordAudioKey: 'ocean_kg2_word_hat',
  },
  {
    letter: 'I',
    lowercase: 'i',
    word: 'Ice',
    arabicMeaning: 'ثلج',
    imageUrl: '',
    imageAlt: 'Ice - ثلج',
    isTemporaryAsset: false,
    emoji: '🧊',
    letterAudioKey: 'ocean_kg2_letter_i',
    letterNameAudioKey: 'ocean_kg2_letter_i_name',
    wordAudioKey: 'ocean_kg2_word_ice',
  },
  {
    letter: 'J',
    lowercase: 'j',
    word: 'Jellyfish',
    arabicMeaning: 'قنديل البحر',
    imageUrl: '',
    imageAlt: 'Jellyfish - قنديل البحر',
    isTemporaryAsset: false,
    emoji: '🪼',
    letterAudioKey: 'ocean_kg2_letter_j',
    letterNameAudioKey: 'ocean_kg2_letter_j_name',
    wordAudioKey: 'ocean_kg2_word_jellyfish',
  },
  {
    letter: 'K',
    lowercase: 'k',
    word: 'King',
    arabicMeaning: 'ملك',
    imageUrl: '',
    imageAlt: 'King - ملك',
    isTemporaryAsset: false,
    emoji: '👑',
    letterAudioKey: 'ocean_kg2_letter_k',
    letterNameAudioKey: 'ocean_kg2_letter_k_name',
    wordAudioKey: 'ocean_kg2_word_king',
  },
  {
    letter: 'L',
    lowercase: 'l',
    word: 'Lap',
    arabicMeaning: 'حِجر',
    imageUrl: '',
    imageAlt: 'Lap - حِجر',
    isTemporaryAsset: false,
    emoji: '🪑',
    letterAudioKey: 'ocean_kg2_letter_l',
    letterNameAudioKey: 'ocean_kg2_letter_l_name',
    wordAudioKey: 'ocean_kg2_word_lap',
  },
  {
    letter: 'M',
    lowercase: 'm',
    word: 'Man',
    arabicMeaning: 'رجل',
    imageUrl: '',
    imageAlt: 'Man - رجل',
    isTemporaryAsset: false,
    emoji: '👨',
    letterAudioKey: 'ocean_kg2_letter_m',
    letterNameAudioKey: 'ocean_kg2_letter_m_name',
    wordAudioKey: 'ocean_kg2_word_man',
  },
  {
    letter: 'N',
    lowercase: 'n',
    word: 'Nose',
    arabicMeaning: 'أنف',
    imageUrl: '',
    imageAlt: 'Nose - أنف',
    isTemporaryAsset: false,
    emoji: '👃',
    letterAudioKey: 'ocean_kg2_letter_n',
    letterNameAudioKey: 'ocean_kg2_letter_n_name',
    wordAudioKey: 'ocean_kg2_word_nose',
  },
  {
    letter: 'O',
    lowercase: 'o',
    word: 'Orange',
    arabicMeaning: 'برتقالة',
    imageUrl: '',
    imageAlt: 'Orange - برتقالة',
    isTemporaryAsset: false,
    emoji: '🍊',
    letterAudioKey: 'ocean_kg2_letter_o',
    letterNameAudioKey: 'ocean_kg2_letter_o_name',
    wordAudioKey: 'ocean_kg2_word_orange',
  },
];

interface OceanDayExercisePlan {
  day: number;
  letters: readonly string[];
  matchLetters: readonly string[];
  wordPicks: ReadonlyArray<{
    id: string;
    targetLetter: string;
    correctWord: string;
    optionWords: readonly string[];
  }>;
  caseCheck: {
    letter: string;
    priorLetter: string;
    expectedCase: 'capital' | 'small';
  };
  titleAr?: string;
  subtitleAr?: string;
  isReviewDay?: boolean;
  scopeLetters?: readonly string[];
}

const OCEAN_KG2_DAY_PLANS: readonly OceanDayExercisePlan[] = [
  {
    day: 1,
    letters: ['A', 'B'],
    matchLetters: ['A', 'B'],
    wordPicks: [
      { id: 'day1_pick_word_1', targetLetter: 'A', correctWord: 'Apple', optionWords: ['Apple', 'Back', 'Bag'] },
      { id: 'day1_pick_word_2', targetLetter: 'B', correctWord: 'Back', optionWords: ['Back', 'Apple', 'Ant'] },
    ],
    caseCheck: { letter: 'A', priorLetter: 'B', expectedCase: 'small' },
  },
  {
    day: 2,
    letters: ['C', 'D'],
    matchLetters: ['B', 'C', 'D'],
    wordPicks: [
      { id: 'day2_pick_word_1', targetLetter: 'C', correctWord: 'Car', optionWords: ['Car', 'Dog', 'Dad', 'Ant'] },
      { id: 'day2_pick_word_2', targetLetter: 'D', correctWord: 'Dad', optionWords: ['Dad', 'Cat', 'Apple', 'Bag'] },
    ],
    caseCheck: { letter: 'D', priorLetter: 'C', expectedCase: 'small' },
  },
  {
    day: 3,
    letters: ['E', 'F'],
    matchLetters: ['D', 'E', 'F'],
    wordPicks: [
      { id: 'day3_pick_word_1', targetLetter: 'E', correctWord: 'Egg', optionWords: ['Egg', 'Fish', 'Cat', 'Dog'] },
      { id: 'day3_pick_word_2', targetLetter: 'F', correctWord: 'Fish', optionWords: ['Fish', 'Egg', 'Car', 'Bag'] },
    ],
    caseCheck: { letter: 'F', priorLetter: 'E', expectedCase: 'capital' },
  },
  {
    day: 4,
    letters: ['G', 'H'],
    matchLetters: ['F', 'G', 'H'],
    wordPicks: [
      { id: 'day4_pick_word_1', targetLetter: 'G', correctWord: 'Goat', optionWords: ['Goat', 'Hat', 'Fish', 'Egg'] },
      { id: 'day4_pick_word_2', targetLetter: 'H', correctWord: 'Hat', optionWords: ['Hat', 'Goat', 'Dad', 'Apple'] },
    ],
    caseCheck: { letter: 'H', priorLetter: 'G', expectedCase: 'small' },
  },
  {
    day: 5,
    letters: ['I', 'J'],
    matchLetters: ['H', 'I', 'J'],
    wordPicks: [
      { id: 'day5_pick_word_1', targetLetter: 'I', correctWord: 'Ice', optionWords: ['Ice', 'Jellyfish', 'Hat', 'Goat'] },
      { id: 'day5_pick_word_2', targetLetter: 'J', correctWord: 'Jellyfish', optionWords: ['Jellyfish', 'Ice', 'Fish', 'Dog'] },
    ],
    caseCheck: { letter: 'J', priorLetter: 'I', expectedCase: 'capital' },
  },
  {
    day: 6,
    letters: ['K', 'L'],
    matchLetters: ['J', 'K', 'L'],
    wordPicks: [
      { id: 'day6_pick_word_1', targetLetter: 'K', correctWord: 'King', optionWords: ['King', 'Lap', 'Jellyfish', 'Ice'] },
      { id: 'day6_pick_word_2', targetLetter: 'L', correctWord: 'Lap', optionWords: ['Lap', 'King', 'Hat', 'Cat'] },
    ],
    caseCheck: { letter: 'L', priorLetter: 'K', expectedCase: 'small' },
  },
  {
    day: 7,
    letters: ['M', 'N'],
    matchLetters: ['L', 'M', 'N'],
    wordPicks: [
      { id: 'day7_pick_word_1', targetLetter: 'M', correctWord: 'Man', optionWords: ['Man', 'Nose', 'Lap', 'King'] },
      { id: 'day7_pick_word_2', targetLetter: 'N', correctWord: 'Nose', optionWords: ['Nose', 'Man', 'Jellyfish', 'Goat'] },
    ],
    caseCheck: { letter: 'N', priorLetter: 'M', expectedCase: 'capital' },
  },
  {
    day: 8,
    letters: ['O'],
    matchLetters: ['M', 'N', 'O'],
    wordPicks: [
      { id: 'day8_pick_word', targetLetter: 'O', correctWord: 'Orange', optionWords: ['Orange', 'Nose', 'Man', 'King'] },
    ],
    caseCheck: { letter: 'O', priorLetter: 'N', expectedCase: 'small' },
  },
  {
    day: 9,
    letters: [],
    isReviewDay: true,
    scopeLetters: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    matchLetters: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
    wordPicks: [
      { id: 'day9_pick_word_1', targetLetter: 'A', correctWord: 'Ant', optionWords: ['Ant', 'Bag', 'Car', 'Dad'] },
      { id: 'day9_pick_word_2', targetLetter: 'B', correctWord: 'Bag', optionWords: ['Bag', 'Cat', 'Dog', 'Egg'] },
    ],
    caseCheck: { letter: 'G', priorLetter: 'F', expectedCase: 'capital' },
    titleAr: 'مراجعة شاملة (١): الحروف A – G',
    subtitleAr: 'مراجعة الحروف والكلمات من A إلى G (Apple – Goat) دون حروف جديدة',
  },
  {
    day: 10,
    letters: [],
    isReviewDay: true,
    scopeLetters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    matchLetters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    wordPicks: [
      { id: 'day10_pick_word_1', targetLetter: 'C', correctWord: 'Cat', optionWords: ['Cat', 'Dog', 'Hat', 'Ice'] },
      { id: 'day10_pick_word_2', targetLetter: 'D', correctWord: 'Dog', optionWords: ['Dog', 'Jellyfish', 'Lap', 'Orange'] },
    ],
    caseCheck: { letter: 'O', priorLetter: 'N', expectedCase: 'capital' },
    titleAr: 'المراجعة الختامية الشاملة: A – O',
    subtitleAr: 'مراجعة تراكمية لجميع الحروف الخمسة عشر (A–O) والكلمات التسع عشرة المعتمدة',
  },
];

function buildOceanLetterGroups(
  letters: readonly string[],
  items: readonly EnglishWordItem[]
) {
  return letters.map((letter) => {
    const slug = letter.toLowerCase();
    return {
      letter,
      lowercase: slug,
      letterAudioKey: `ocean_kg2_letter_${slug}`,
      letterNameAudioKey: `ocean_kg2_letter_${slug}_name`,
      words: items.filter((item) => item.letter === letter).map((item) => ({ ...item })),
    };
  });
}

function buildOceanKg2EnglishCurriculum(): EnglishClassroomCurriculum {
  const items = OCEAN_KG2_ENGLISH_ITEMS.map((item) => ({ ...item }));
  const byWord = new Map(items.map((item) => [item.word, item]));
  const days: Record<number, ClassroomEnglishDayLesson> = {};
  const seenLetters: string[] = [];

  for (const plan of OCEAN_KG2_DAY_PLANS) {
    const isReview = Boolean(plan.isReviewDay);
    const scopeLetters = isReview
      ? [...(plan.scopeLetters ?? [])]
      : [...seenLetters, ...plan.letters];

    const previousItems = isReview
      ? items.filter((item) => scopeLetters.includes(item.letter))
      : items.filter((item) => seenLetters.includes(item.letter));
    const targetItems = isReview
      ? []
      : items.filter((item) => plan.letters.includes(item.letter));
    const activeItems = isReview
      ? previousItems
      : items.filter((item) => scopeLetters.includes(item.letter));

    const groupLetters = isReview ? scopeLetters : plan.letters;
    const letterGroups = buildOceanLetterGroups(groupLetters, items);

    const exercises: EnglishInteractiveExercise[] = [
      {
        id: `day${plan.day}_match_case`,
        kind: 'match_uppercase_lowercase',
        promptAr: isReview
          ? 'مراجعة التوصيل: صِل الحروف الكبيرة بالحروف الصغيرة المناسبة:'
          : 'صِل كل حرف كبير بالحرف الصغير المناسب له:',
        targetLetter: plan.matchLetters[plan.matchLetters.length - 1],
        matchPairs: plan.matchLetters.map((letter) => ({
          uppercase: letter,
          lowercase: letter.toLowerCase(),
        })),
      },
      ...plan.wordPicks.map(
        (pick): EnglishInteractiveExercise => ({
          id: pick.id,
          kind: 'pick_word_by_letter',
          promptAr: `اختر الكلمة التي تبدأ بالحرف (${pick.targetLetter}):`,
          targetLetter: pick.targetLetter,
          wordOptions: pick.optionWords.map((word) => {
            const found = byWord.get(word)!;
            return {
              letter: found.letter,
              lowercase: found.lowercase,
              word: found.word,
              arabicMeaning: found.arabicMeaning,
              imageUrl: found.imageUrl,
            };
          }),
          correctWord: pick.correctWord,
        })
      ),
      {
        id: `day${plan.day}_distinguish_case`,
        kind: 'distinguish_case',
        promptAr:
          plan.caseCheck.expectedCase === 'small'
            ? `${isReview ? 'مراجعة: ' : ''}ميّز الحرف الصغير (Small) للحرف (${plan.caseCheck.letter}):`
            : `${isReview ? 'مراجعة: ' : ''}ميّز الحرف الكبير (Capital) للحرف (${plan.caseCheck.letter}):`,
        targetLetter: plan.caseCheck.letter,
        expectedCase: plan.caseCheck.expectedCase,
        caseChoices: [
          plan.caseCheck.letter,
          plan.caseCheck.letter.toLowerCase(),
          plan.caseCheck.priorLetter,
          plan.caseCheck.priorLetter.toLowerCase(),
        ],
        correctChar:
          plan.caseCheck.expectedCase === 'small'
            ? plan.caseCheck.letter.toLowerCase()
            : plan.caseCheck.letter,
      },
    ];

    const letterAudioKeys = groupLetters.map(
      (letter) => `ocean_kg2_letter_${letter.toLowerCase()}`
    );
    const letterNameAudioKeys = groupLetters.map(
      (letter) => `ocean_kg2_letter_${letter.toLowerCase()}_name`
    );
    const wordAudioKeys = (isReview ? activeItems : targetItems).map(
      (item) => `ocean_kg2_word_${toAudioSlug(item.word)}`
    );

    const titleAr = isReview
      ? plan.titleAr!
      : plan.letters.length === 2
        ? `حرفا ${plan.letters[0]} و ${plan.letters[1]} — ${targetItems.map((i) => i.word).join(' · ')}`
        : `حرف ${plan.letters[0]} / ${plan.letters[0].toLowerCase()} — ${targetItems[0]?.word ?? ''}`;

    const subtitleAr = isReview
      ? plan.subtitleAr!
      : `${targetItems.map((i) => `${i.word} (${i.arabicMeaning})`).join(' · ')}`;

    days[plan.day] = {
      day: plan.day,
      classroomId: 'ocean',
      grade: 'KG2',
      lessonType: isReview ? 'review' : 'new_letter',
      isReviewDay: isReview,
      titleAr,
      subtitleAr,
      targetItem: isReview ? undefined : targetItems[0],
      targetItems: isReview ? [] : targetItems,
      targetLetters: isReview ? [] : [...plan.letters],
      letterGroups,
      previousItems,
      activeItems,
      writingPractice: {
        enabled: true,
        uppercaseTargets: [...groupLetters],
        lowercaseTargets: groupLetters.map((l) => l.toLowerCase()),
      },
      audioKeys: {
        letterAudioKey: isReview
          ? 'ocean_kg2_lets_review'
          : letterAudioKeys[0],
        letterNameAudioKey: isReview
          ? undefined
          : letterNameAudioKeys[0],
        wordAudioKey: isReview
          ? 'ocean_kg2_wonderful_work'
          : wordAudioKeys[0],
        letterAudioKeys,
        letterNameAudioKeys,
        wordAudioKeys,
        reviewPhraseKey: 'ocean_kg2_lets_review',
        celebrationPhraseKey: 'ocean_kg2_wonderful_work',
        closingPhraseKey: 'ocean_kg2_keep_learning',
      },
      exercises,
    };

    if (!isReview) {
      seenLetters.push(...plan.letters);
    }
  }

  return {
    classroomId: 'ocean',
    grade: 'KG2',
    curriculumVersion: 'ocean_kg2_v1',
    isCustomClassroomCurriculum: true,
    totalNewLetters: 15,
    totalDays: 10,
    reviewDays: [9, 10],
    items,
    days,
  };
}

export const OCEAN_KG2_ENGLISH_CURRICULUM: EnglishClassroomCurriculum =
  buildOceanKg2EnglishCurriculum();

/**
 * Legacy adapter preserving untouched curricula for fun (KG3) and train (KG3)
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
 */
export const CUSTOM_ENGLISH_CURRICULA: Partial<
  Record<ClassroomId, EnglishClassroomCurriculum>
> = {
  honey: HONEY_KG1_ENGLISH_CURRICULUM,
  ocean: OCEAN_KG2_ENGLISH_CURRICULUM,
};
