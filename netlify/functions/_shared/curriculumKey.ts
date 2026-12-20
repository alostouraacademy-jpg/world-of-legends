/**
 * Server-only authoritative answer key for auto-graded subjects (English & Math)
 * across the 10-day curriculum of World of Legends.
 *
 * SECURITY BOUNDARY:
 * - MUST ONLY be imported by server-side Netlify Functions.
 * - NEVER import this module inside `src/` or any browser bundle.
 */

import { isEnglishKubraClassroom } from './englishKubra';

export type AutoGradedSubjectId = 'english' | 'math';
export type ManualSubjectId = 'noor' | 'quran';

interface EnglishDayKey {
  letter: string;
  word: string;
  arabicMeaning: string;
  allowedLetters: readonly string[];
  badgeName: string;
}

interface MathDayKey {
  targetNumber: number;
  allowedNumbers: readonly number[];
  badgeName: string;
  feedbackSuccess?: string;
  feedbackRetry?: string;
}

interface NoorDayKey {
  lessonTitle: string;
  syllables: readonly string[];
  badgeName: string;
}

interface QuranDayKey {
  surahId: string;
  surahName: string;
  ayahNumber: number;
  ayahRange: string;
  versesCount: number;
  audioSlotKey: string;
  badgeName: string;
}

interface DayCurriculumKey {
  day: number;
  english: EnglishDayKey;
  math: MathDayKey;
  noor: NoorDayKey;
  quran: QuranDayKey;
}

const SERVER_CURRICULUM_KEYS: Readonly<Record<number, DayCurriculumKey>> = {
  1: {
    day: 1,
    english: {
      letter: 'A',
      word: 'Apple',
      arabicMeaning: 'تفاحة',
      allowedLetters: ['A', 'B', 'C'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 2,
      allowedNumbers: [1, 2, 3],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'ممتاز! عدد النجوم هو ٢',
      feedbackRetry: 'حاول مرة أخرى! عدّ النجوم اللامعة بعناية',
    },
    noor: {
      lessonTitle: 'حرف الألف والباء بالفتحة',
      syllables: ['أَ', 'بَ', 'تَ'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 285,
      ayahRange: 'الآية ٢٨٥',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_285',
      badgeName: 'حافظ النور',
    },
  },
  2: {
    day: 2,
    english: {
      letter: 'B',
      word: 'Bee',
      arabicMeaning: 'نحلة',
      allowedLetters: ['B', 'A', 'D'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 4,
      allowedNumbers: [3, 4, 5],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'رائع يا بطل! عدد النجوم الذهبية هو ٤',
      feedbackRetry: 'حاول مرة أخرى! أعدّ عدّ النجوم واحدة واحدة',
    },
    noor: {
      lessonTitle: 'حرف الثاء والجيم بالفتحة',
      syllables: ['حَ', 'جَ', 'بَ'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 285,
      ayahRange: 'الآية ٢٨٥',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_285',
      badgeName: 'حافظ النور',
    },
  },
  3: {
    day: 3,
    english: {
      letter: 'C',
      word: 'Cat',
      arabicMeaning: 'قطة',
      allowedLetters: ['C', 'E', 'B'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 3,
      allowedNumbers: [2, 3, 4],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'أحسنت! جمع ١ + ٢ يساوي ٣',
      feedbackRetry: 'حاول مرة أخرى! اجمع نجمة واحدة مع نجمتين',
    },
    noor: {
      lessonTitle: 'حروف الخاء والدال والذال',
      syllables: ['دَ', 'خَ', 'لَ'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 285,
      ayahRange: 'الآية ٢٨٥',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_285',
      badgeName: 'حافظ النور',
    },
  },
  4: {
    day: 4,
    english: {
      letter: 'D',
      word: 'Duck',
      arabicMeaning: 'بطة',
      allowedLetters: ['D', 'C', 'F'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 4,
      allowedNumbers: [3, 4, 5],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'عبقري! جمع ٢ + ٢ يساوي ٤',
      feedbackRetry: 'حاول مرة أخرى! اجمع المجموعتين معاً',
    },
    noor: {
      lessonTitle: 'حروف الراء والزاي والسين',
      syllables: ['سَ', 'رَ', 'حَ'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 285,
      ayahRange: 'الآية ٢٨٥',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_285',
      badgeName: 'حافظ النور',
    },
  },
  5: {
    day: 5,
    english: {
      letter: 'E',
      word: 'Elephant',
      arabicMeaning: 'فيل',
      allowedLetters: ['E', 'A', 'G'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 1,
      allowedNumbers: [1, 3, 4],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'ممتاز! العدد الأصغر بين ٤ و ١ هو ١',
      feedbackRetry: 'حاول مرة أخرى! ابحث عن المجموعة التي فيها نجوم أقل',
    },
    noor: {
      lessonTitle: 'حروف الشين والصاد والضاد',
      syllables: ['صَ', 'دَ', 'قَ'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 285,
      ayahRange: 'الآية ٢٨٥',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_285',
      badgeName: 'حافظ النور',
    },
  },
  6: {
    day: 6,
    english: {
      letter: 'F',
      word: 'Fish',
      arabicMeaning: 'سمكة',
      allowedLetters: ['F', 'D', 'H'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 5,
      allowedNumbers: [2, 3, 5],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'رائع جداً! العدد الأكبر بين ٢ و ٥ هو ٥',
      feedbackRetry: 'حاول مرة أخرى! ابحث عن المجموعة التي فيها نجوم أكثر',
    },
    noor: {
      lessonTitle: 'حركة الكسرة الجميلة',
      syllables: ['شَ', 'رِ', 'بَ'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 286,
      ayahRange: 'الآية ٢٨٦',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_286',
      badgeName: 'حافظ النور',
    },
  },
  7: {
    day: 7,
    english: {
      letter: 'G',
      word: 'Giraffe',
      arabicMeaning: 'زرافة',
      allowedLetters: ['G', 'E', 'I'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 2,
      allowedNumbers: [1, 2, 3],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'أحسنت! ٢ أصغر من ٤ ( ٢ < ٤ )',
      feedbackRetry: 'حاول مرة أخرى! هل ٢ أكبر أم أصغر من ٤؟',
    },
    noor: {
      lessonTitle: 'حركة الضمة المشرقة',
      syllables: ['كُ', 'تِ', 'بَ'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 286,
      ayahRange: 'الآية ٢٨٦',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_286',
      badgeName: 'حافظ النور',
    },
  },
  8: {
    day: 8,
    english: {
      letter: 'H',
      word: 'House',
      arabicMeaning: 'بيت',
      allowedLetters: ['H', 'F', 'J'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 1,
      allowedNumbers: [1, 2, 3],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'عبقري الأرقام! ٤ أكبر من ١ ( ٤ > ١ )',
      feedbackRetry: 'حاول مرة أخرى! هل ٤ أكبر أم أصغر من ١؟',
    },
    noor: {
      lessonTitle: 'المد بالألف',
      syllables: ['قَا', 'لَ'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 286,
      ayahRange: 'الآية ٢٨٦',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_286',
      badgeName: 'حافظ النور',
    },
  },
  9: {
    day: 9,
    english: {
      letter: 'I',
      word: 'Igloo',
      arabicMeaning: 'كوخ ثلجي',
      allowedLetters: ['I', 'H', 'G'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 3,
      allowedNumbers: [1, 2, 3],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'بطل الرياضيات! المجموعتان متساويتان: ٣ يساوي ٣ ( ٣ = ٣ )',
      feedbackRetry: 'حاول مرة أخرى! لاحظ أن المجموعتين لهما نفس عدد النجوم',
    },
    noor: {
      lessonTitle: 'المد بالواو والياء',
      syllables: ['نُو', 'رِي'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 286,
      ayahRange: 'الآية ٢٨٦',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_286',
      badgeName: 'حافظ النور',
    },
  },
  10: {
    day: 10,
    english: {
      letter: 'J',
      word: 'Joy',
      arabicMeaning: 'فرح',
      allowedLetters: ['J', 'A', 'I'],
      badgeName: 'نجم الإنجليزية',
    },
    math: {
      targetNumber: 5,
      allowedNumbers: [3, 4, 5],
      badgeName: 'عبقري الأرقام',
      feedbackSuccess: 'أنت بطل مدينة الأرقام! جمع ٤ + ١ يساوي ٥',
      feedbackRetry: 'حاول مرة أخرى يا بطل! اجمع ٤ نجوم مع نجمة واحدة',
    },
    noor: {
      lessonTitle: 'قراءة جملة كاملة',
      syllables: ['قَـ', 'رَ', 'أَ'],
      badgeName: 'قارئ نور البيان',
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahNumber: 286,
      ayahRange: 'الآية ٢٨٦',
      versesCount: 1,
      audioSlotKey: 'minshawi_baqarah_286',
      badgeName: 'حافظ النور',
    },
  },
};

export type VerifyAutoAnswerResult =
  | {
      valid: false;
      error: string;
    }
  | {
      valid: true;
      correct: boolean;
      badgeName: string;
      feedback: string;
    };

export type VerifyManualSubmissionResult =
  | {
      valid: false;
      error: string;
    }
  | {
      valid: true;
      feedback: string;
      submissionMeta: Record<string, unknown>;
    };

export interface VerifyAutoAnswerOptions {
  classroomId?: string;
}

interface HoneyServerWordItem {
  letter: string;
  lowercase: string;
  word: string;
  arabicMeaning: string;
}

type HoneyServerExerciseSpec =
  | {
      id: string;
      kind: 'match_uppercase_lowercase';
      matchPairs: readonly { uppercase: string; lowercase: string }[];
    }
  | {
      id: string;
      kind: 'pick_word_by_letter';
      targetLetter: string;
      correctWord: string;
      allowedWords: readonly string[];
    }
  | {
      id: string;
      kind: 'distinguish_case';
      targetLetter: string;
      expectedCase: 'capital' | 'small';
      allowedChars: readonly string[];
      correctChar: string;
    };

export interface HoneyServerEnglishDayKey {
  day: number;
  lessonType: 'new_letter' | 'review';
  isReviewDay: boolean;
  targetLetter: string;
  targetLowercase: string;
  targetWord: string;
  arabicMeaning: string;
  allowedLetters: readonly string[];
  allowedWords: readonly string[];
  badgeName: string;
  exercises: readonly HoneyServerExerciseSpec[];
}

const HONEY_SERVER_ITEMS: readonly HoneyServerWordItem[] = [
  { letter: 'A', lowercase: 'a', word: 'Apple', arabicMeaning: 'تفاحة' },
  { letter: 'B', lowercase: 'b', word: 'Banana', arabicMeaning: 'موزة' },
  { letter: 'C', lowercase: 'c', word: 'Cat', arabicMeaning: 'قطة' },
  { letter: 'D', lowercase: 'd', word: 'Dog', arabicMeaning: 'كلب' },
  { letter: 'E', lowercase: 'e', word: 'Ear', arabicMeaning: 'أذن' },
  { letter: 'F', lowercase: 'f', word: 'Fan', arabicMeaning: 'مروحة' },
  { letter: 'G', lowercase: 'g', word: 'Goat', arabicMeaning: 'ماعز' },
];

function buildHoneyServerEnglishKeys(): Readonly<Record<number, HoneyServerEnglishDayKey>> {
  const keys: Record<number, HoneyServerEnglishDayKey> = {};

  for (let idx = 0; idx < HONEY_SERVER_ITEMS.length; idx++) {
    const day = idx + 1;
    const target = HONEY_SERVER_ITEMS[idx];
    const scope = HONEY_SERVER_ITEMS.slice(0, idx + 1);
    const allowedLetters = scope.map((i) => i.letter);
    const allowedWords = scope.map((i) => i.word);
    const exercises: HoneyServerExerciseSpec[] = [];

    if (idx === 0) {
      exercises.push({
        id: `day${day}_distinguish_case`,
        kind: 'distinguish_case',
        targetLetter: target.letter,
        expectedCase: 'small',
        allowedChars: [target.letter, target.lowercase],
        correctChar: target.lowercase,
      });
      exercises.push({
        id: `day${day}_pick_word`,
        kind: 'pick_word_by_letter',
        targetLetter: target.letter,
        correctWord: target.word,
        allowedWords,
      });
    } else {
      const prev = HONEY_SERVER_ITEMS[idx - 1];
      const matchWindow = scope.slice(Math.max(0, scope.length - 3));
      const expectedCase: 'capital' | 'small' = day % 2 === 0 ? 'small' : 'capital';
      const correctChar = expectedCase === 'small' ? target.lowercase : target.letter;

      exercises.push({
        id: `day${day}_match_case`,
        kind: 'match_uppercase_lowercase',
        matchPairs: matchWindow.map((i) => ({
          uppercase: i.letter,
          lowercase: i.lowercase,
        })),
      });
      exercises.push({
        id: `day${day}_pick_word`,
        kind: 'pick_word_by_letter',
        targetLetter: target.letter,
        correctWord: target.word,
        allowedWords,
      });
      exercises.push({
        id: `day${day}_distinguish_case`,
        kind: 'distinguish_case',
        targetLetter: target.letter,
        expectedCase,
        allowedChars: [target.letter, target.lowercase, prev.letter, prev.lowercase],
        correctChar,
      });
    }

    keys[day] = {
      day,
      lessonType: 'new_letter',
      isReviewDay: false,
      targetLetter: target.letter,
      targetLowercase: target.lowercase,
      targetWord: target.word,
      arabicMeaning: target.arabicMeaning,
      allowedLetters,
      allowedWords,
      badgeName: 'نجم الإنجليزية',
      exercises,
    };
  }

  const reviewSpecs: ReadonlyArray<{
    day: number;
    scopeLetters: readonly string[];
    focusWordLetter: string;
    caseCheck: { letter: string; expectedCase: 'capital' | 'small' };
  }> = [
    {
      day: 8,
      scopeLetters: ['A', 'B', 'C', 'D'],
      focusWordLetter: 'B',
      caseCheck: { letter: 'D', expectedCase: 'small' },
    },
    {
      day: 9,
      scopeLetters: ['E', 'F', 'G'],
      focusWordLetter: 'F',
      caseCheck: { letter: 'G', expectedCase: 'capital' },
    },
    {
      day: 10,
      scopeLetters: ['A', 'B', 'C', 'D', 'E', 'F', 'G'],
      focusWordLetter: 'G',
      caseCheck: { letter: 'E', expectedCase: 'small' },
    },
  ];

  for (const spec of reviewSpecs) {
    const scopeSet = new Set(spec.scopeLetters);
    const scope = HONEY_SERVER_ITEMS.filter((i) => scopeSet.has(i.letter));
    const focus = scope.find((i) => i.letter === spec.focusWordLetter) ?? scope[0];
    const caseItem = scope.find((i) => i.letter === spec.caseCheck.letter) ?? scope[0];
    const priorForCase = scope.filter((i) => i.letter !== caseItem.letter);
    const prevCaseItem = priorForCase[priorForCase.length - 1];
    const allowedWords = scope.map((i) => i.word);

    keys[spec.day] = {
      day: spec.day,
      lessonType: 'review',
      isReviewDay: true,
      targetLetter: focus.letter,
      targetLowercase: focus.lowercase,
      targetWord: focus.word,
      arabicMeaning: focus.arabicMeaning,
      allowedLetters: scope.map((i) => i.letter),
      allowedWords,
      badgeName: 'نجم الإنجليزية',
      exercises: [
        {
          id: `day${spec.day}_match_case`,
          kind: 'match_uppercase_lowercase',
          matchPairs: scope.map((i) => ({
            uppercase: i.letter,
            lowercase: i.lowercase,
          })),
        },
        {
          id: `day${spec.day}_pick_word`,
          kind: 'pick_word_by_letter',
          targetLetter: focus.letter,
          correctWord: focus.word,
          allowedWords,
        },
        {
          id: `day${spec.day}_distinguish_case`,
          kind: 'distinguish_case',
          targetLetter: caseItem.letter,
          expectedCase: spec.caseCheck.expectedCase,
          allowedChars: prevCaseItem
            ? [caseItem.letter, caseItem.lowercase, prevCaseItem.letter, prevCaseItem.lowercase]
            : [caseItem.letter, caseItem.lowercase],
          correctChar:
            spec.caseCheck.expectedCase === 'small'
              ? caseItem.lowercase
              : caseItem.letter,
        },
      ],
    };
  }

  return Object.freeze(keys);
}

const HONEY_SERVER_ENGLISH_KEYS = buildHoneyServerEnglishKeys();

export function getHoneyEnglishServerKey(
  day: number
): HoneyServerEnglishDayKey | undefined {
  return HONEY_SERVER_ENGLISH_KEYS[day];
}

function verifyHoneyEnglishAnswer(
  day: number,
  answerObj: Record<string, unknown>
): VerifyAutoAnswerResult {
  const honeyKey = HONEY_SERVER_ENGLISH_KEYS[day];
  if (!honeyKey) {
    return { valid: false, error: 'اليوم المطلوب غير موجود في منهج العسل المعتمد.' };
  }

  // Reject unexpected control/forged keys at top level of answer
  for (const key of Object.keys(answerObj)) {
    if (key !== 'letter' && key !== 'mode' && key !== 'exercises') {
      return { valid: false, error: 'بيانات إجابة اللغة الإنجليزية تحتوي حقولًا غير مسموح بها.' };
    }
  }

  // Mode 1: Structured KG1 interactive exercises (matching, word pick, capital/small distinction)
  if (answerObj.mode !== undefined || answerObj.exercises !== undefined) {
    if (answerObj.mode !== 'honey_kg1_v1' || !Array.isArray(answerObj.exercises)) {
      return { valid: false, error: 'صيغة تمارين منهج العسل غير صالحة.' };
    }

    const submitted = answerObj.exercises as unknown[];
    if (submitted.length !== honeyKey.exercises.length) {
      return {
        valid: false,
        error: 'يجب إكمال جميع التمارين المطلوبة لدرس اليوم قبل الإرسال.',
      };
    }

    const byId = new Map<string, Record<string, unknown>>();
    for (const rawItem of submitted) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        return { valid: false, error: 'أحد التمارين المرسلة غير صالح.' };
      }
      const itemObj = rawItem as Record<string, unknown>;
      const id = typeof itemObj.id === 'string' ? itemObj.id.trim() : '';
      if (!id || byId.has(id)) {
        return { valid: false, error: 'معرف التمرين مفقود أو مكرر.' };
      }
      byId.set(id, itemObj);
    }

    for (const spec of honeyKey.exercises) {
      const sub = byId.get(spec.id);
      if (!sub || sub.kind !== spec.kind) {
        return {
          valid: false,
          error: 'التمارين المرسلة لا تطابق هيكل تمارين درس العسل لليوم.',
        };
      }

      if (spec.kind === 'match_uppercase_lowercase') {
        if (!Array.isArray(sub.pairs) || sub.pairs.length !== spec.matchPairs.length) {
          return {
            valid: false,
            error: 'بيانات تمرين توصيل الحروف الكبيرة والصغيرة غير مكتملة.',
          };
        }

        const expectedMap = new Map(
          spec.matchPairs.map((p) => [p.uppercase, p.lowercase])
        );
        const allowedSmallSet = new Set(spec.matchPairs.map((p) => p.lowercase));
        const seenUpper = new Set<string>();
        const seenLower = new Set<string>();
        let allMatched = true;

        for (const rawPair of sub.pairs) {
          if (!rawPair || typeof rawPair !== 'object' || Array.isArray(rawPair)) {
            return { valid: false, error: 'بيانات زوج التوصيل غير صالحة.' };
          }
          const pair = rawPair as Record<string, unknown>;
          const upper = typeof pair.uppercase === 'string' ? pair.uppercase.trim() : '';
          const lower = typeof pair.lowercase === 'string' ? pair.lowercase.trim() : '';

          if (!expectedMap.has(upper) || !allowedSmallSet.has(lower)) {
            return {
              valid: false,
              error: 'توصيل الحروف يحتوي حروفًا خارج نطاق درس اليوم.',
            };
          }
          if (seenUpper.has(upper) || seenLower.has(lower)) {
            return {
              valid: false,
              error: 'لا يمكن تكرار الحرف في تمرين التوصيل.',
            };
          }
          seenUpper.add(upper);
          seenLower.add(lower);

          if (expectedMap.get(upper) !== lower) {
            allMatched = false;
          }
        }

        if (!allMatched) {
          return {
            valid: true,
            correct: false,
            badgeName: honeyKey.badgeName,
            feedback: 'راجع توصيل الحرف الكبير بالحرف الصغير المناسب له وحاول مرة أخرى.',
          };
        }
      } else if (spec.kind === 'pick_word_by_letter') {
        const targetLetter =
          typeof sub.targetLetter === 'string' ? sub.targetLetter.trim() : '';
        const selectedWord =
          typeof sub.selectedWord === 'string' ? sub.selectedWord.trim() : '';

        if (targetLetter !== spec.targetLetter) {
          return {
            valid: false,
            error: 'الحرف المستهدف في تمرين الكلمة لا يطابق درس اليوم.',
          };
        }
        if (!spec.allowedWords.includes(selectedWord)) {
          return {
            valid: false,
            error: 'الكلمة المختارة لا تنتمي لقائمة كلمات منهج العسل لهذا اليوم.',
          };
        }
        if (selectedWord !== spec.correctWord) {
          return {
            valid: true,
            correct: false,
            badgeName: honeyKey.badgeName,
            feedback: `هذه الكلمة هي ${selectedWord}، اختر الكلمة التي تبدأ بحرف ${spec.targetLetter}`,
          };
        }
      } else if (spec.kind === 'distinguish_case') {
        const targetLetter =
          typeof sub.targetLetter === 'string' ? sub.targetLetter.trim() : '';
        const expectedCase = sub.expectedCase;
        const selectedChar =
          typeof sub.selectedChar === 'string' ? sub.selectedChar.trim() : '';

        if (
          targetLetter !== spec.targetLetter ||
          expectedCase !== spec.expectedCase
        ) {
          return {
            valid: false,
            error: 'بيانات تمرين التمييز بين الكبير والصغير غير مطابقة للدرس.',
          };
        }
        if (!spec.allowedChars.includes(selectedChar)) {
          return {
            valid: false,
            error: 'الحرف المختار خارج خيارات تمرين التمييز.',
          };
        }
        if (selectedChar !== spec.correctChar) {
          return {
            valid: true,
            correct: false,
            badgeName: honeyKey.badgeName,
            feedback:
              spec.expectedCase === 'small'
                ? `انتبه لحجم الحرف: المطلوب هو الحرف الصغير (${spec.targetLetter.toLowerCase()})`
                : `انتبه لحجم الحرف: المطلوب هو الحرف الكبير (${spec.targetLetter})`,
          };
        }
      }
    }

    return {
      valid: true,
      correct: true,
      badgeName: honeyKey.badgeName,
      feedback: honeyKey.isReviewDay
        ? `ممتاز يا بطل العسل! أتممت مراجعة اليوم ${day} بنجاح`
        : `أحسنت! ${honeyKey.targetLetter} / ${honeyKey.targetLowercase} مثل ${honeyKey.targetWord} (${honeyKey.arabicMeaning})`,
    };
  }

  // Mode 2: Legacy single-letter payload { letter } scoped strictly to honey KG1 (A-G only)
  const rawLetter = answerObj.letter;
  if (typeof rawLetter !== 'string') {
    return { valid: false, error: 'يجب اختيار بطاقة الحرف الإنجليزي أولًا.' };
  }
  const letter = rawLetter.trim().toUpperCase();
  if (!honeyKey.allowedLetters.includes(letter)) {
    return {
      valid: false,
      error: 'الخيار المرسل لا ينتمي لحروف منهج فصل العسل المعتمدة لهذا اليوم.',
    };
  }

  if (letter !== honeyKey.targetLetter) {
    return {
      valid: true,
      correct: false,
      badgeName: honeyKey.badgeName,
      feedback: `إجابة غير صحيحة، ابحث عن حرف ${honeyKey.targetLetter}`,
    };
  }

  return {
    valid: true,
    correct: true,
    badgeName: honeyKey.badgeName,
    feedback: honeyKey.isReviewDay
      ? `ممتاز يا بطل العسل! أتممت مراجعة اليوم ${day} بنجاح`
      : `أحسنت! ${honeyKey.targetLetter} / ${honeyKey.targetLowercase} مثل ${honeyKey.targetWord} (${honeyKey.arabicMeaning})`,
  };
}

export interface OceanServerEnglishDayKey {
  day: number;
  lessonType: 'new_letter' | 'review';
  isReviewDay: boolean;
  targetLetters: readonly string[];
  targetWords: readonly string[];
  targetLetter: string;
  targetLowercase: string;
  targetWord: string;
  arabicMeaning: string;
  allowedLetters: readonly string[];
  allowedWords: readonly string[];
  badgeName: string;
  exercises: readonly HoneyServerExerciseSpec[];
}

const OCEAN_SERVER_ITEMS: readonly HoneyServerWordItem[] = [
  { letter: 'A', lowercase: 'a', word: 'Apple', arabicMeaning: 'تفاحة' },
  { letter: 'A', lowercase: 'a', word: 'Ant', arabicMeaning: 'نملة' },
  { letter: 'B', lowercase: 'b', word: 'Back', arabicMeaning: 'خلف' },
  { letter: 'B', lowercase: 'b', word: 'Bag', arabicMeaning: 'حقيبة' },
  { letter: 'C', lowercase: 'c', word: 'Cat', arabicMeaning: 'قطة' },
  { letter: 'C', lowercase: 'c', word: 'Car', arabicMeaning: 'سيارة' },
  { letter: 'D', lowercase: 'd', word: 'Dog', arabicMeaning: 'كلب' },
  { letter: 'D', lowercase: 'd', word: 'Dad', arabicMeaning: 'أب' },
  { letter: 'E', lowercase: 'e', word: 'Egg', arabicMeaning: 'بيضة' },
  { letter: 'F', lowercase: 'f', word: 'Fish', arabicMeaning: 'سمكة' },
  { letter: 'G', lowercase: 'g', word: 'Goat', arabicMeaning: 'ماعز' },
  { letter: 'H', lowercase: 'h', word: 'Hat', arabicMeaning: 'قبعة' },
  { letter: 'I', lowercase: 'i', word: 'Ice', arabicMeaning: 'ثلج' },
  { letter: 'J', lowercase: 'j', word: 'Jellyfish', arabicMeaning: 'قنديل البحر' },
  { letter: 'K', lowercase: 'k', word: 'King', arabicMeaning: 'ملك' },
  { letter: 'L', lowercase: 'l', word: 'Lap', arabicMeaning: 'حِجر' },
  { letter: 'M', lowercase: 'm', word: 'Man', arabicMeaning: 'رجل' },
  { letter: 'N', lowercase: 'n', word: 'Nose', arabicMeaning: 'أنف' },
  { letter: 'O', lowercase: 'o', word: 'Orange', arabicMeaning: 'برتقالة' },
];

const OCEAN_SERVER_DAY_SPECS: ReadonlyArray<{
  day: number;
  letters: readonly string[];
  matchLetters: readonly string[];
  wordPicks: ReadonlyArray<{
    id: string;
    targetLetter: string;
    correctWord: string;
  }>;
  caseCheck: { letter: string; priorLetter: string; expectedCase: 'capital' | 'small' };
  isReviewDay?: boolean;
  scopeLetters?: readonly string[];
}> = [
  {
    day: 1,
    letters: ['A', 'B'],
    matchLetters: ['A', 'B'],
    wordPicks: [
      { id: 'day1_pick_word_1', targetLetter: 'A', correctWord: 'Apple' },
      { id: 'day1_pick_word_2', targetLetter: 'B', correctWord: 'Back' },
    ],
    caseCheck: { letter: 'A', priorLetter: 'B', expectedCase: 'small' },
  },
  {
    day: 2,
    letters: ['C', 'D'],
    matchLetters: ['B', 'C', 'D'],
    wordPicks: [
      { id: 'day2_pick_word_1', targetLetter: 'C', correctWord: 'Car' },
      { id: 'day2_pick_word_2', targetLetter: 'D', correctWord: 'Dad' },
    ],
    caseCheck: { letter: 'D', priorLetter: 'C', expectedCase: 'small' },
  },
  {
    day: 3,
    letters: ['E', 'F'],
    matchLetters: ['D', 'E', 'F'],
    wordPicks: [
      { id: 'day3_pick_word_1', targetLetter: 'E', correctWord: 'Egg' },
      { id: 'day3_pick_word_2', targetLetter: 'F', correctWord: 'Fish' },
    ],
    caseCheck: { letter: 'F', priorLetter: 'E', expectedCase: 'capital' },
  },
  {
    day: 4,
    letters: ['G', 'H'],
    matchLetters: ['F', 'G', 'H'],
    wordPicks: [
      { id: 'day4_pick_word_1', targetLetter: 'G', correctWord: 'Goat' },
      { id: 'day4_pick_word_2', targetLetter: 'H', correctWord: 'Hat' },
    ],
    caseCheck: { letter: 'H', priorLetter: 'G', expectedCase: 'small' },
  },
  {
    day: 5,
    letters: ['I', 'J'],
    matchLetters: ['H', 'I', 'J'],
    wordPicks: [
      { id: 'day5_pick_word_1', targetLetter: 'I', correctWord: 'Ice' },
      { id: 'day5_pick_word_2', targetLetter: 'J', correctWord: 'Jellyfish' },
    ],
    caseCheck: { letter: 'J', priorLetter: 'I', expectedCase: 'capital' },
  },
  {
    day: 6,
    letters: ['K', 'L'],
    matchLetters: ['J', 'K', 'L'],
    wordPicks: [
      { id: 'day6_pick_word_1', targetLetter: 'K', correctWord: 'King' },
      { id: 'day6_pick_word_2', targetLetter: 'L', correctWord: 'Lap' },
    ],
    caseCheck: { letter: 'L', priorLetter: 'K', expectedCase: 'small' },
  },
  {
    day: 7,
    letters: ['M', 'N'],
    matchLetters: ['L', 'M', 'N'],
    wordPicks: [
      { id: 'day7_pick_word_1', targetLetter: 'M', correctWord: 'Man' },
      { id: 'day7_pick_word_2', targetLetter: 'N', correctWord: 'Nose' },
    ],
    caseCheck: { letter: 'N', priorLetter: 'M', expectedCase: 'capital' },
  },
  {
    day: 8,
    letters: ['O'],
    matchLetters: ['M', 'N', 'O'],
    wordPicks: [
      { id: 'day8_pick_word', targetLetter: 'O', correctWord: 'Orange' },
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
      { id: 'day9_pick_word_1', targetLetter: 'A', correctWord: 'Ant' },
      { id: 'day9_pick_word_2', targetLetter: 'B', correctWord: 'Bag' },
    ],
    caseCheck: { letter: 'G', priorLetter: 'F', expectedCase: 'capital' },
  },
  {
    day: 10,
    letters: [],
    isReviewDay: true,
    scopeLetters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    matchLetters: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O'],
    wordPicks: [
      { id: 'day10_pick_word_1', targetLetter: 'C', correctWord: 'Cat' },
      { id: 'day10_pick_word_2', targetLetter: 'D', correctWord: 'Dog' },
    ],
    caseCheck: { letter: 'O', priorLetter: 'N', expectedCase: 'capital' },
  },
];

function buildOceanServerEnglishKeys(): Readonly<Record<number, OceanServerEnglishDayKey>> {
  const keys: Record<number, OceanServerEnglishDayKey> = {};
  const seenLetters: string[] = [];

  for (const spec of OCEAN_SERVER_DAY_SPECS) {
    const isReview = Boolean(spec.isReviewDay);
    const scopeLetters = isReview
      ? [...(spec.scopeLetters ?? [])]
      : [...seenLetters, ...spec.letters];
    const scopeItems = OCEAN_SERVER_ITEMS.filter((item) =>
      scopeLetters.includes(item.letter)
    );
    const dayItems = isReview
      ? scopeItems
      : OCEAN_SERVER_ITEMS.filter((item) => spec.letters.includes(item.letter));
    const allowedWords = scopeItems.map((item) => item.word);
    const focusWordItem =
      OCEAN_SERVER_ITEMS.find((i) => i.word === spec.wordPicks[0].correctWord) ??
      dayItems[0];

    const exercises: HoneyServerExerciseSpec[] = [
      {
        id: `day${spec.day}_match_case`,
        kind: 'match_uppercase_lowercase',
        matchPairs: spec.matchLetters.map((letter) => ({
          uppercase: letter,
          lowercase: letter.toLowerCase(),
        })),
      },
      ...spec.wordPicks.map(
        (pick): HoneyServerExerciseSpec => ({
          id: pick.id,
          kind: 'pick_word_by_letter',
          targetLetter: pick.targetLetter,
          correctWord: pick.correctWord,
          allowedWords,
        })
      ),
      {
        id: `day${spec.day}_distinguish_case`,
        kind: 'distinguish_case',
        targetLetter: spec.caseCheck.letter,
        expectedCase: spec.caseCheck.expectedCase,
        allowedChars: [
          spec.caseCheck.letter,
          spec.caseCheck.letter.toLowerCase(),
          spec.caseCheck.priorLetter,
          spec.caseCheck.priorLetter.toLowerCase(),
        ],
        correctChar:
          spec.caseCheck.expectedCase === 'small'
            ? spec.caseCheck.letter.toLowerCase()
            : spec.caseCheck.letter,
      },
    ];

    keys[spec.day] = {
      day: spec.day,
      lessonType: isReview ? 'review' : 'new_letter',
      isReviewDay: isReview,
      targetLetters: isReview ? [focusWordItem.letter] : [...spec.letters],
      targetWords: dayItems.map((item) => item.word),
      targetLetter: focusWordItem.letter,
      targetLowercase: focusWordItem.lowercase,
      targetWord: focusWordItem.word,
      arabicMeaning: focusWordItem.arabicMeaning,
      allowedLetters: Array.from(new Set(scopeLetters)),
      allowedWords,
      badgeName: 'نجم الإنجليزية',
      exercises,
    };

    if (!isReview) {
      seenLetters.push(...spec.letters);
    }
  }

  return Object.freeze(keys);
}

const OCEAN_SERVER_ENGLISH_KEYS = buildOceanServerEnglishKeys();

export function getOceanEnglishServerKey(
  day: number
): OceanServerEnglishDayKey | undefined {
  return OCEAN_SERVER_ENGLISH_KEYS[day];
}

export function verifyOceanEnglishAnswer(
  day: number,
  answerObj: Record<string, unknown>
): VerifyAutoAnswerResult {
  const oceanKey = OCEAN_SERVER_ENGLISH_KEYS[day];
  if (!oceanKey) {
    return { valid: false, error: 'اليوم المطلوب غير موجود في منهج المحيط المعتمد.' };
  }

  for (const key of Object.keys(answerObj)) {
    if (key !== 'letter' && key !== 'mode' && key !== 'exercises') {
      return {
        valid: false,
        error: 'بيانات إجابة اللغة الإنجليزية تحتوي حقولًا غير مسموح بها.',
      };
    }
  }

  // Mode 1: Structured KG2 interactive exercises
  if (answerObj.mode !== undefined || answerObj.exercises !== undefined) {
    if (answerObj.mode !== 'ocean_kg2_v1' || !Array.isArray(answerObj.exercises)) {
      return { valid: false, error: 'صيغة تمارين منهج المحيط غير صالحة.' };
    }

    const submitted = answerObj.exercises as unknown[];
    if (submitted.length !== oceanKey.exercises.length) {
      return {
        valid: false,
        error: 'يجب إكمال جميع التمارين المطلوبة لدرس اليوم قبل الإرسال.',
      };
    }

    const byId = new Map<string, Record<string, unknown>>();
    for (const rawItem of submitted) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        return { valid: false, error: 'أحد التمارين المرسلة غير صالح.' };
      }
      const itemObj = rawItem as Record<string, unknown>;
      const id = typeof itemObj.id === 'string' ? itemObj.id.trim() : '';
      if (!id || byId.has(id)) {
        return { valid: false, error: 'معرف التمرين مفقود أو مكرر.' };
      }
      byId.set(id, itemObj);
    }

    for (const spec of oceanKey.exercises) {
      const sub = byId.get(spec.id);
      if (!sub || sub.kind !== spec.kind) {
        return {
          valid: false,
          error: 'التمارين المرسلة لا تطابق هيكل تمارين درس المحيط لليوم.',
        };
      }

      if (spec.kind === 'match_uppercase_lowercase') {
        if (!Array.isArray(sub.pairs) || sub.pairs.length !== spec.matchPairs.length) {
          return {
            valid: false,
            error: 'بيانات تمرين توصيل الحروف الكبيرة والصغيرة غير مكتملة.',
          };
        }

        const expectedMap = new Map(
          spec.matchPairs.map((p) => [p.uppercase, p.lowercase])
        );
        const allowedSmallSet = new Set(spec.matchPairs.map((p) => p.lowercase));
        const seenUpper = new Set<string>();
        const seenLower = new Set<string>();
        let allMatched = true;

        for (const rawPair of sub.pairs) {
          if (!rawPair || typeof rawPair !== 'object' || Array.isArray(rawPair)) {
            return { valid: false, error: 'بيانات زوج التوصيل غير صالحة.' };
          }
          const pair = rawPair as Record<string, unknown>;
          const upper = typeof pair.uppercase === 'string' ? pair.uppercase.trim() : '';
          const lower = typeof pair.lowercase === 'string' ? pair.lowercase.trim() : '';

          if (!expectedMap.has(upper) || !allowedSmallSet.has(lower)) {
            return {
              valid: false,
              error: 'توصيل الحروف يحتوي حروفًا خارج نطاق درس اليوم.',
            };
          }
          if (seenUpper.has(upper) || seenLower.has(lower)) {
            return {
              valid: false,
              error: 'لا يمكن تكرار الحرف في تمرين التوصيل.',
            };
          }
          seenUpper.add(upper);
          seenLower.add(lower);

          if (expectedMap.get(upper) !== lower) {
            allMatched = false;
          }
        }

        if (!allMatched) {
          return {
            valid: true,
            correct: false,
            badgeName: oceanKey.badgeName,
            feedback: 'راجع توصيل الحرف الكبير بالحرف الصغير المناسب له وحاول مرة أخرى.',
          };
        }
      } else if (spec.kind === 'pick_word_by_letter') {
        const targetLetter =
          typeof sub.targetLetter === 'string' ? sub.targetLetter.trim() : '';
        const selectedWord =
          typeof sub.selectedWord === 'string' ? sub.selectedWord.trim() : '';

        if (targetLetter !== spec.targetLetter) {
          return {
            valid: false,
            error: 'الحرف المستهدف في تمرين الكلمة لا يطابق درس اليوم.',
          };
        }
        if (!spec.allowedWords.includes(selectedWord)) {
          return {
            valid: false,
            error: 'الكلمة المختارة لا تنتمي لقائمة كلمات منهج المحيط لهذا اليوم.',
          };
        }
        if (selectedWord !== spec.correctWord) {
          return {
            valid: true,
            correct: false,
            badgeName: oceanKey.badgeName,
            feedback: `هذه الكلمة هي ${selectedWord}، اختر الكلمة التي تبدأ بحرف ${spec.targetLetter}`,
          };
        }
      } else if (spec.kind === 'distinguish_case') {
        const targetLetter =
          typeof sub.targetLetter === 'string' ? sub.targetLetter.trim() : '';
        const expectedCase = sub.expectedCase;
        const selectedChar =
          typeof sub.selectedChar === 'string' ? sub.selectedChar.trim() : '';

        if (
          targetLetter !== spec.targetLetter ||
          expectedCase !== spec.expectedCase
        ) {
          return {
            valid: false,
            error: 'بيانات تمرين التمييز بين الكبير والصغير غير مطابقة للدرس.',
          };
        }
        if (!spec.allowedChars.includes(selectedChar)) {
          return {
            valid: false,
            error: 'الحرف المختار خارج خيارات تمرين التمييز.',
          };
        }
        if (selectedChar !== spec.correctChar) {
          return {
            valid: true,
            correct: false,
            badgeName: oceanKey.badgeName,
            feedback:
              spec.expectedCase === 'small'
                ? `انتبه لحجم الحرف: المطلوب هو الحرف الصغير (${spec.targetLetter.toLowerCase()})`
                : `انتبه لحجم الحرف: المطلوب هو الحرف الكبير (${spec.targetLetter})`,
          };
        }
      }
    }

    return {
      valid: true,
      correct: true,
      badgeName: oceanKey.badgeName,
      feedback: oceanKey.isReviewDay
        ? `ممتاز يا بطل المحيط! أتممت مراجعة اليوم ${day} بنجاح`
        : `أحسنت! أتممت درس المحيط لليوم ${day} (${oceanKey.targetLetters.join(' – ')}) بنجاح`,
    };
  }

  // Mode 2: Single-letter payload { letter } scoped strictly to ocean KG2 (A–O)
  const rawLetter = answerObj.letter;
  if (typeof rawLetter !== 'string') {
    return { valid: false, error: 'يجب اختيار بطاقة الحرف الإنجليزي أولًا.' };
  }
  const letter = rawLetter.trim().toUpperCase();
  if (!oceanKey.allowedLetters.includes(letter)) {
    return {
      valid: false,
      error: 'الخيار المرسل لا ينتمي لحروف منهج فصل المحيط المعتمدة لهذا اليوم.',
    };
  }

  if (!oceanKey.targetLetters.includes(letter)) {
    return {
      valid: true,
      correct: false,
      badgeName: oceanKey.badgeName,
      feedback: `إجابة غير صحيحة، ابحث عن حرف ${oceanKey.targetLetters.join(' أو ')}`,
    };
  }

  return {
    valid: true,
    correct: true,
    badgeName: oceanKey.badgeName,
    feedback: oceanKey.isReviewDay
      ? `ممتاز يا بطل المحيط! أتممت مراجعة اليوم ${day} بنجاح`
      : `أحسنت! ${oceanKey.targetLetter} / ${oceanKey.targetLowercase} مثل ${oceanKey.targetWord} (${oceanKey.arabicMeaning})`,
  };
}

type YoungMathServerExerciseSpec =
  | {
      id: string;
      kind: 'count_and_choose';
      allowedNumbers: readonly number[];
      correctNumber: number;
    }
  | {
      id: string;
      kind: 'choose_target_number';
      allowedNumbers: readonly number[];
      correctNumber: number;
    }
  | {
      id: string;
      kind: 'addition_within_5';
      allowedNumbers: readonly number[];
      correctSum: number;
    }
  | {
      id: string;
      kind: 'compare_greater_smaller';
      greaterPair: readonly [number, number];
      smallerPair: readonly [number, number];
      correctGreater: number;
      correctSmaller: number;
    }
  | {
      id: string;
      kind: 'ordering_asc_desc';
      ascendingItems: readonly number[];
      descendingItems: readonly number[];
      correctAscending: readonly number[];
      correctDescending: readonly number[];
    }
  | {
      id: string;
      kind: 'prev_next_number';
      prevOptions: readonly number[];
      nextOptions: readonly number[];
      correctPrevious: number;
      correctNext: number;
    };

export interface YoungMathServerDayKey {
  day: number;
  lessonType: 'number_intro' | 'skills_practice';
  isSkillsPracticeDay: boolean;
  targetNumber?: number;
  learnedNumbers: readonly number[];
  badgeName: string;
  exercises: readonly YoungMathServerExerciseSpec[];
}

const YOUNG_MATH_SERVER_KEYS: Readonly<Record<number, YoungMathServerDayKey>> =
  Object.freeze({
    1: {
      day: 1,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumber: 1,
      learnedNumbers: [1],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day1_count',
          kind: 'count_and_choose',
          allowedNumbers: [1],
          correctNumber: 1,
        },
        {
          id: 'day1_choose',
          kind: 'choose_target_number',
          allowedNumbers: [1],
          correctNumber: 1,
        },
      ],
    },
    2: {
      day: 2,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumber: 2,
      learnedNumbers: [1, 2],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day2_count',
          kind: 'count_and_choose',
          allowedNumbers: [1, 2],
          correctNumber: 2,
        },
        {
          id: 'day2_choose_prev',
          kind: 'choose_target_number',
          allowedNumbers: [1, 2],
          correctNumber: 1,
        },
        {
          id: 'day2_count_prev',
          kind: 'count_and_choose',
          allowedNumbers: [1, 2],
          correctNumber: 1,
        },
      ],
    },
    3: {
      day: 3,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumber: 3,
      learnedNumbers: [1, 2, 3],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day3_count',
          kind: 'count_and_choose',
          allowedNumbers: [1, 2, 3],
          correctNumber: 3,
        },
        {
          id: 'day3_choose',
          kind: 'choose_target_number',
          allowedNumbers: [1, 2, 3],
          correctNumber: 3,
        },
        {
          id: 'day3_count_prev',
          kind: 'count_and_choose',
          allowedNumbers: [1, 2, 3],
          correctNumber: 2,
        },
      ],
    },
    4: {
      day: 4,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumber: 4,
      learnedNumbers: [1, 2, 3, 4],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day4_count',
          kind: 'count_and_choose',
          allowedNumbers: [2, 3, 4],
          correctNumber: 4,
        },
        {
          id: 'day4_choose',
          kind: 'choose_target_number',
          allowedNumbers: [1, 2, 3, 4],
          correctNumber: 4,
        },
        {
          id: 'day4_count_prev',
          kind: 'count_and_choose',
          allowedNumbers: [1, 3, 4],
          correctNumber: 3,
        },
      ],
    },
    5: {
      day: 5,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumber: 5,
      learnedNumbers: [1, 2, 3, 4, 5],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day5_count',
          kind: 'count_and_choose',
          allowedNumbers: [3, 4, 5],
          correctNumber: 5,
        },
        {
          id: 'day5_choose',
          kind: 'choose_target_number',
          allowedNumbers: [1, 2, 3, 4, 5],
          correctNumber: 5,
        },
        {
          id: 'day5_count_prev',
          kind: 'count_and_choose',
          allowedNumbers: [2, 4, 5],
          correctNumber: 4,
        },
      ],
    },
    6: {
      day: 6,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day6_addition',
          kind: 'addition_within_5',
          allowedNumbers: [1, 2, 3],
          correctSum: 2,
        },
        {
          id: 'day6_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [1, 3],
          smallerPair: [2, 4],
          correctGreater: 3,
          correctSmaller: 2,
        },
        {
          id: 'day6_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [2, 1, 3],
          descendingItems: [1, 3, 2],
          correctAscending: [1, 2, 3],
          correctDescending: [3, 2, 1],
        },
        {
          id: 'day6_prev_next',
          kind: 'prev_next_number',
          prevOptions: [1, 2, 3],
          nextOptions: [1, 2, 3],
          correctPrevious: 1,
          correctNext: 3,
        },
      ],
    },
    7: {
      day: 7,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day7_addition',
          kind: 'addition_within_5',
          allowedNumbers: [2, 3, 4],
          correctSum: 3,
        },
        {
          id: 'day7_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [2, 5],
          smallerPair: [1, 4],
          correctGreater: 5,
          correctSmaller: 1,
        },
        {
          id: 'day7_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [4, 1, 3],
          descendingItems: [1, 4, 2],
          correctAscending: [1, 3, 4],
          correctDescending: [4, 2, 1],
        },
        {
          id: 'day7_prev_next',
          kind: 'prev_next_number',
          prevOptions: [1, 2, 4],
          nextOptions: [2, 4, 5],
          correctPrevious: 2,
          correctNext: 4,
        },
      ],
    },
    8: {
      day: 8,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day8_addition',
          kind: 'addition_within_5',
          allowedNumbers: [3, 4, 5],
          correctSum: 4,
        },
        {
          id: 'day8_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [4, 3],
          smallerPair: [5, 2],
          correctGreater: 4,
          correctSmaller: 2,
        },
        {
          id: 'day8_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [5, 2, 3],
          descendingItems: [2, 5, 3],
          correctAscending: [2, 3, 5],
          correctDescending: [5, 3, 2],
        },
        {
          id: 'day8_prev_next',
          kind: 'prev_next_number',
          prevOptions: [2, 3, 5],
          nextOptions: [3, 4, 5],
          correctPrevious: 3,
          correctNext: 5,
        },
      ],
    },
    9: {
      day: 9,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day9_addition',
          kind: 'addition_within_5',
          allowedNumbers: [3, 4, 5],
          correctSum: 5,
        },
        {
          id: 'day9_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [1, 5],
          smallerPair: [3, 2],
          correctGreater: 5,
          correctSmaller: 2,
        },
        {
          id: 'day9_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [3, 5, 1],
          descendingItems: [1, 5, 4],
          correctAscending: [1, 3, 5],
          correctDescending: [5, 4, 1],
        },
        {
          id: 'day9_prev_next',
          kind: 'prev_next_number',
          prevOptions: [3, 4, 5],
          nextOptions: [1, 2, 3],
          correctPrevious: 4,
          correctNext: 2,
        },
      ],
    },
    10: {
      day: 10,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'day10_addition',
          kind: 'addition_within_5',
          allowedNumbers: [2, 4, 5],
          correctSum: 5,
        },
        {
          id: 'day10_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [5, 4],
          smallerPair: [3, 1],
          correctGreater: 5,
          correctSmaller: 1,
        },
        {
          id: 'day10_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [4, 1, 5, 2],
          descendingItems: [2, 5, 1, 4],
          correctAscending: [1, 2, 4, 5],
          correctDescending: [5, 4, 2, 1],
        },
        {
          id: 'day10_prev_next',
          kind: 'prev_next_number',
          prevOptions: [1, 2, 4],
          nextOptions: [3, 4, 5],
          correctPrevious: 2,
          correctNext: 5,
        },
      ],
    },
  });

export function getYoungLearnersMathServerKey(
  day: number
): YoungMathServerDayKey | undefined {
  return YOUNG_MATH_SERVER_KEYS[day];
}

export type KG3MathServerExerciseSpec =
  | {
      id: string;
      kind: 'count_and_choose';
      allowedNumbers: readonly number[];
      correctNumber: number;
    }
  | {
      id: string;
      kind: 'choose_target_number';
      allowedNumbers: readonly number[];
      correctNumber: number;
    }
  | {
      id: string;
      kind: 'addition_within_10';
      allowedNumbers: readonly number[];
      correctSum: number;
    }
  | {
      id: string;
      kind: 'subtraction_within_10';
      allowedNumbers: readonly number[];
      correctDifference: number;
    }
  | {
      id: string;
      kind: 'compare_greater_smaller';
      greaterPair: readonly [number, number];
      smallerPair: readonly [number, number];
      correctGreater: number;
      correctSmaller: number;
    }
  | {
      id: string;
      kind: 'ordering_asc_desc';
      ascendingItems: readonly number[];
      descendingItems: readonly number[];
      correctAscending: readonly number[];
      correctDescending: readonly number[];
    };

export interface KG3MathServerDayKey {
  day: number;
  lessonType: 'number_intro' | 'skills_practice';
  isSkillsPracticeDay: boolean;
  targetNumbers?: readonly number[];
  learnedNumbers: readonly number[];
  badgeName: string;
  exercises: readonly KG3MathServerExerciseSpec[];
}

const KG3_MATH_SERVER_KEYS: Readonly<Record<number, KG3MathServerDayKey>> =
  Object.freeze({
    1: {
      day: 1,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumbers: [1, 2],
      learnedNumbers: [1, 2],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day1_count_1',
          kind: 'count_and_choose',
          allowedNumbers: [1, 2],
          correctNumber: 1,
        },
        {
          id: 'kg3_day1_count_2',
          kind: 'count_and_choose',
          allowedNumbers: [1, 2],
          correctNumber: 2,
        },
        {
          id: 'kg3_day1_choose_target',
          kind: 'choose_target_number',
          allowedNumbers: [1, 2],
          correctNumber: 2,
        },
      ],
    },
    2: {
      day: 2,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumbers: [3, 4],
      learnedNumbers: [1, 2, 3, 4],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day2_count_3',
          kind: 'count_and_choose',
          allowedNumbers: [1, 2, 3, 4],
          correctNumber: 3,
        },
        {
          id: 'kg3_day2_count_4',
          kind: 'count_and_choose',
          allowedNumbers: [2, 3, 4],
          correctNumber: 4,
        },
        {
          id: 'kg3_day2_choose_target',
          kind: 'choose_target_number',
          allowedNumbers: [1, 2, 3, 4],
          correctNumber: 3,
        },
      ],
    },
    3: {
      day: 3,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumbers: [5, 6],
      learnedNumbers: [1, 2, 3, 4, 5, 6],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day3_count_5',
          kind: 'count_and_choose',
          allowedNumbers: [3, 4, 5, 6],
          correctNumber: 5,
        },
        {
          id: 'kg3_day3_count_6',
          kind: 'count_and_choose',
          allowedNumbers: [4, 5, 6],
          correctNumber: 6,
        },
        {
          id: 'kg3_day3_choose_target',
          kind: 'choose_target_number',
          allowedNumbers: [2, 4, 6],
          correctNumber: 6,
        },
      ],
    },
    4: {
      day: 4,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumbers: [7, 8],
      learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day4_count_7',
          kind: 'count_and_choose',
          allowedNumbers: [5, 6, 7, 8],
          correctNumber: 7,
        },
        {
          id: 'kg3_day4_count_8',
          kind: 'count_and_choose',
          allowedNumbers: [6, 7, 8],
          correctNumber: 8,
        },
        {
          id: 'kg3_day4_choose_target',
          kind: 'choose_target_number',
          allowedNumbers: [3, 5, 7, 8],
          correctNumber: 7,
        },
      ],
    },
    5: {
      day: 5,
      lessonType: 'number_intro',
      isSkillsPracticeDay: false,
      targetNumbers: [9, 10],
      learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day5_count_9',
          kind: 'count_and_choose',
          allowedNumbers: [7, 8, 9, 10],
          correctNumber: 9,
        },
        {
          id: 'kg3_day5_count_10',
          kind: 'count_and_choose',
          allowedNumbers: [8, 9, 10],
          correctNumber: 10,
        },
        {
          id: 'kg3_day5_choose_target',
          kind: 'choose_target_number',
          allowedNumbers: [5, 8, 10],
          correctNumber: 10,
        },
      ],
    },
    6: {
      day: 6,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day6_addition',
          kind: 'addition_within_10',
          allowedNumbers: [4, 5, 6],
          correctSum: 5,
        },
        {
          id: 'kg3_day6_subtraction',
          kind: 'subtraction_within_10',
          allowedNumbers: [3, 4, 5],
          correctDifference: 4,
        },
        {
          id: 'kg3_day6_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [4, 8],
          smallerPair: [3, 7],
          correctGreater: 8,
          correctSmaller: 3,
        },
        {
          id: 'kg3_day6_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [2, 5, 9],
          descendingItems: [9, 5, 2],
          correctAscending: [2, 5, 9],
          correctDescending: [9, 5, 2],
        },
        {
          id: 'kg3_day6_counting',
          kind: 'count_and_choose',
          allowedNumbers: [3, 5, 7],
          correctNumber: 5,
        },
      ],
    },
    7: {
      day: 7,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day7_addition',
          kind: 'addition_within_10',
          allowedNumbers: [6, 7, 8],
          correctSum: 7,
        },
        {
          id: 'kg3_day7_subtraction',
          kind: 'subtraction_within_10',
          allowedNumbers: [4, 5, 6],
          correctDifference: 5,
        },
        {
          id: 'kg3_day7_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [7, 3],
          smallerPair: [4, 9],
          correctGreater: 7,
          correctSmaller: 4,
        },
        {
          id: 'kg3_day7_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [1, 4, 8],
          descendingItems: [8, 4, 1],
          correctAscending: [1, 4, 8],
          correctDescending: [8, 4, 1],
        },
        {
          id: 'kg3_day7_counting',
          kind: 'count_and_choose',
          allowedNumbers: [5, 7, 9],
          correctNumber: 7,
        },
      ],
    },
    8: {
      day: 8,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day8_addition',
          kind: 'addition_within_10',
          allowedNumbers: [7, 8, 9],
          correctSum: 9,
        },
        {
          id: 'kg3_day8_subtraction',
          kind: 'subtraction_within_10',
          allowedNumbers: [4, 5, 6],
          correctDifference: 5,
        },
        {
          id: 'kg3_day8_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [6, 10],
          smallerPair: [2, 8],
          correctGreater: 10,
          correctSmaller: 2,
        },
        {
          id: 'kg3_day8_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [3, 6, 10],
          descendingItems: [10, 6, 3],
          correctAscending: [3, 6, 10],
          correctDescending: [10, 6, 3],
        },
        {
          id: 'kg3_day8_counting',
          kind: 'count_and_choose',
          allowedNumbers: [6, 8, 10],
          correctNumber: 8,
        },
      ],
    },
    9: {
      day: 9,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day9_addition',
          kind: 'addition_within_10',
          allowedNumbers: [8, 9, 10],
          correctSum: 9,
        },
        {
          id: 'kg3_day9_subtraction',
          kind: 'subtraction_within_10',
          allowedNumbers: [4, 5, 6],
          correctDifference: 5,
        },
        {
          id: 'kg3_day9_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [9, 5],
          smallerPair: [1, 7],
          correctGreater: 9,
          correctSmaller: 1,
        },
        {
          id: 'kg3_day9_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [2, 7, 10],
          descendingItems: [10, 7, 2],
          correctAscending: [2, 7, 10],
          correctDescending: [10, 7, 2],
        },
        {
          id: 'kg3_day9_counting',
          kind: 'count_and_choose',
          allowedNumbers: [7, 9, 10],
          correctNumber: 9,
        },
      ],
    },
    10: {
      day: 10,
      lessonType: 'skills_practice',
      isSkillsPracticeDay: true,
      learnedNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      badgeName: 'عبقري الأرقام',
      exercises: [
        {
          id: 'kg3_day10_addition',
          kind: 'addition_within_10',
          allowedNumbers: [8, 9, 10],
          correctSum: 10,
        },
        {
          id: 'kg3_day10_subtraction',
          kind: 'subtraction_within_10',
          allowedNumbers: [6, 7, 8],
          correctDifference: 7,
        },
        {
          id: 'kg3_day10_compare',
          kind: 'compare_greater_smaller',
          greaterPair: [8, 4],
          smallerPair: [3, 9],
          correctGreater: 8,
          correctSmaller: 3,
        },
        {
          id: 'kg3_day10_ordering',
          kind: 'ordering_asc_desc',
          ascendingItems: [1, 5, 10],
          descendingItems: [10, 5, 1],
          correctAscending: [1, 5, 10],
          correctDescending: [10, 5, 1],
        },
        {
          id: 'kg3_day10_counting',
          kind: 'count_and_choose',
          allowedNumbers: [8, 9, 10],
          correctNumber: 10,
        },
      ],
    },
  });

export function getKG3MathServerKey(
  day: number
): KG3MathServerDayKey | undefined {
  return KG3_MATH_SERVER_KEYS[day];
}


function isStrictInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && Number.isFinite(value);
}

function hasOnlyAllowedKeys(
  obj: Record<string, unknown>,
  allowed: readonly string[]
): boolean {
  const allowedSet = new Set(allowed);
  return Object.keys(obj).every((k) => allowedSet.has(k));
}

function arraysEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function isPermutationOf(
  rawArr: unknown,
  expectedItems: readonly number[]
): rawArr is number[] {
  if (!Array.isArray(rawArr) || rawArr.length !== expectedItems.length) {
    return false;
  }
  const seen = new Set<number>();
  const expectedSet = new Set<number>(expectedItems);
  for (const val of rawArr) {
    if (!isStrictInt(val) || !expectedSet.has(val) || seen.has(val)) {
      return false;
    }
    seen.add(val);
  }
  return seen.size === expectedSet.size;
}

function verifyYoungLearnersMathAnswer(
  day: number,
  answerObj: Record<string, unknown>
): VerifyAutoAnswerResult {
  const mathKey = YOUNG_MATH_SERVER_KEYS[day];
  if (!mathKey) {
    return {
      valid: false,
      error: 'اليوم المطلوب غير موجود في منهج رياضيات الصغار المعتمد.',
    };
  }

  if (!hasOnlyAllowedKeys(answerObj, ['mode', 'exercises'])) {
    return {
      valid: false,
      error: 'بيانات إجابة الرياضيات تحتوي حقولًا غير مسموح بها.',
    };
  }

  if (answerObj.mode !== 'young_math_v1' || !Array.isArray(answerObj.exercises)) {
    return {
      valid: false,
      error: 'صيغة إجابة رياضيات الصغار غير صالحة.',
    };
  }

  const submitted = answerObj.exercises as unknown[];
  if (submitted.length !== mathKey.exercises.length) {
    return {
      valid: false,
      error: 'يجب إكمال جميع تمارين درس الرياضيات قبل الإرسال.',
    };
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const rawItem of submitted) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return { valid: false, error: 'أحد تمارين الرياضيات المرسلة غير صالح.' };
    }
    const itemObj = rawItem as Record<string, unknown>;
    const id = typeof itemObj.id === 'string' ? itemObj.id.trim() : '';
    if (!id || byId.has(id)) {
      return { valid: false, error: 'معرف تمرين الرياضيات مفقود أو مكرر.' };
    }
    byId.set(id, itemObj);
  }

  const learnedSet = new Set<number>(mathKey.learnedNumbers);
  let firstWrongFeedback: string | null = null;

  for (const spec of mathKey.exercises) {
    const sub = byId.get(spec.id);
    if (!sub || sub.kind !== spec.kind) {
      return {
        valid: false,
        error: 'التمارين المرسلة لا تطابق هيكل درس الرياضيات لهذا اليوم.',
      };
    }

    if (spec.kind === 'count_and_choose' || spec.kind === 'choose_target_number') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'selectedNumber'])) {
        return {
          valid: false,
          error: 'بيانات تمرين الرياضيات تحتوي حقولًا غير مسموح بها.',
        };
      }
      const num = sub.selectedNumber;
      if (!isStrictInt(num)) {
        return { valid: false, error: 'يجب اختيار عدد صحيح لإجابة التمرين.' };
      }
      if (!learnedSet.has(num) || !spec.allowedNumbers.includes(num)) {
        return {
          valid: false,
          error: 'الرقم المرسل خارج نطاق الأرقام المتعلمة لهذا اليوم.',
        };
      }
      if (num !== spec.correctNumber && !firstWrongFeedback) {
        firstWrongFeedback =
          spec.kind === 'count_and_choose'
            ? 'عدّ العناصر مرة أخرى بعناية ثم اختر الرقم الصحيح.'
            : `انتبه لشكل الرقم المطلوب (${spec.correctNumber}) وحاول مرة أخرى.`;
      }
    } else if (spec.kind === 'addition_within_5') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'selectedNumber'])) {
        return {
          valid: false,
          error: 'بيانات تمرين الجمع تحتوي حقولًا غير مسموح بها.',
        };
      }
      const num = sub.selectedNumber;
      if (!isStrictInt(num) || !spec.allowedNumbers.includes(num) || num < 1 || num > 5) {
        return {
          valid: false,
          error: 'ناتج الجمع المرسل خارج النطاق المعتمد لهذا التمرين (١–٥).',
        };
      }
      if (num !== spec.correctSum && !firstWrongFeedback) {
        firstWrongFeedback = 'أعد عدّ المجموعتين معًا لإيجاد ناتج الجمع الصحيح.';
      }
    } else if (spec.kind === 'compare_greater_smaller') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'greaterNumber', 'smallerNumber'])) {
        return {
          valid: false,
          error: 'بيانات تمرين الأكبر والأصغر تحتوي حقولًا غير مسموح بها.',
        };
      }
      const g = sub.greaterNumber;
      const s = sub.smallerNumber;
      if (!isStrictInt(g) || !isStrictInt(s)) {
        return {
          valid: false,
          error: 'يجب اختيار العدد الأكبر والعدد الأصغر كأعداد صحيحة.',
        };
      }
      if (!spec.greaterPair.includes(g) || !spec.smallerPair.includes(s)) {
        return {
          valid: false,
          error: 'الأعداد المختارة في تمرين المقارنة خارج خيارات المسألة.',
        };
      }
      if ((g !== spec.correctGreater || s !== spec.correctSmaller) && !firstWrongFeedback) {
        firstWrongFeedback = 'راجع اختيار العدد الأكبر والعدد الأصغر وحاول مجددًا.';
      }
    } else if (spec.kind === 'ordering_asc_desc') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'ascending', 'descending'])) {
        return {
          valid: false,
          error: 'بيانات تمرين الترتيب تحتوي حقولًا غير مسموح بها.',
        };
      }
      if (
        !isPermutationOf(sub.ascending, spec.ascendingItems) ||
        !isPermutationOf(sub.descending, spec.descendingItems)
      ) {
        return {
          valid: false,
          error: 'الأعداد في تمرين الترتيب التصاعدي والتنازلي غير مكتملة أو مكررة أو خارج النطاق.',
        };
      }
      if (
        (!arraysEqual(sub.ascending, spec.correctAscending) ||
          !arraysEqual(sub.descending, spec.correctDescending)) &&
        !firstWrongFeedback
      ) {
        firstWrongFeedback =
          'تحقق من الترتيب التصاعدي (من الأصغر للأكبر) والتنازلي (من الأكبر للأصغر).';
      }
    } else if (spec.kind === 'prev_next_number') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'previousNumber', 'nextNumber'])) {
        return {
          valid: false,
          error: 'بيانات تمرين العدد السابق واللاحق تحتوي حقولًا غير مسموح بها.',
        };
      }
      const prev = sub.previousNumber;
      const next = sub.nextNumber;
      if (!isStrictInt(prev) || !isStrictInt(next)) {
        return {
          valid: false,
          error: 'يجب اختيار العدد السابق والعدد اللاحق كأعداد صحيحة.',
        };
      }
      if (
        !spec.prevOptions.includes(prev) ||
        !spec.nextOptions.includes(next) ||
        prev < 1 ||
        prev > 5 ||
        next < 1 ||
        next > 5
      ) {
        return {
          valid: false,
          error: 'إجابة العدد السابق أو اللاحق خارج خيارات التمرين (١–٥).',
        };
      }
      if ((prev !== spec.correctPrevious || next !== spec.correctNext) && !firstWrongFeedback) {
        firstWrongFeedback = 'تأمل خط الأعداد (١ إلى ٥) لاختيار العدد السابق واللاحق الصحيحين.';
      }
    }
  }

  if (firstWrongFeedback) {
    return {
      valid: true,
      correct: false,
      badgeName: mathKey.badgeName,
      feedback: firstWrongFeedback,
    };
  }

  return {
    valid: true,
    correct: true,
    badgeName: mathKey.badgeName,
    feedback: mathKey.isSkillsPracticeDay
      ? `رائع يا بطل الأرقام! أتممت مهارات اليوم ${day} الأربع بنجاح`
      : `ممتاز يا بطل! أتقنت درس الرقم ${mathKey.targetNumber} بنجاح`,
  };
}

function verifyKG3MathAnswer(
  day: number,
  answerObj: Record<string, unknown>,
  classroomId?: string
): VerifyAutoAnswerResult {
  if (classroomId !== 'fun' && classroomId !== 'train') {
    return {
      valid: false,
      error: 'منهج رياضيات KG3 مخصص لفصلي مملكة المرح والقطار فقط.',
    };
  }

  const mathKey = KG3_MATH_SERVER_KEYS[day];
  if (!mathKey) {
    return {
      valid: false,
      error: 'اليوم المطلوب غير موجود في منهج رياضيات KG3 المعتمد.',
    };
  }

  if (!hasOnlyAllowedKeys(answerObj, ['mode', 'exercises'])) {
    return {
      valid: false,
      error: 'بيانات إجابة الرياضيات تحتوي حقولًا غير مسموح بها.',
    };
  }

  if (answerObj.mode !== 'kg3_math_v1' || !Array.isArray(answerObj.exercises)) {
    return {
      valid: false,
      error: 'صيغة إجابة رياضيات KG3 غير صالحة.',
    };
  }

  const submitted = answerObj.exercises as unknown[];
  if (submitted.length !== mathKey.exercises.length) {
    return {
      valid: false,
      error: 'يجب إكمال جميع تمارين درس الرياضيات لهذا اليوم قبل الإرسال.',
    };
  }

  const byId = new Map<string, Record<string, unknown>>();
  for (const rawItem of submitted) {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      return { valid: false, error: 'أحد تمارين الرياضيات المرسلة غير صالح.' };
    }
    const itemObj = rawItem as Record<string, unknown>;
    const id = typeof itemObj.id === 'string' ? itemObj.id.trim() : '';
    if (!id || byId.has(id)) {
      return { valid: false, error: 'معرف تمرين الرياضيات مفقود أو مكرر.' };
    }
    byId.set(id, itemObj);
  }

  const learnedSet = new Set<number>(mathKey.learnedNumbers);
  let firstWrongFeedback: string | null = null;

  for (const spec of mathKey.exercises) {
    const sub = byId.get(spec.id);
    if (!sub || sub.kind !== spec.kind) {
      return {
        valid: false,
        error: 'التمارين المرسلة لا تطابق هيكل درس الرياضيات لهذا اليوم.',
      };
    }

    if (spec.kind === 'count_and_choose' || spec.kind === 'choose_target_number') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'selectedNumber'])) {
        return {
          valid: false,
          error: 'بيانات تمرين الرياضيات تحتوي حقولًا غير مسموح بها.',
        };
      }
      const num = sub.selectedNumber;
      if (!isStrictInt(num)) {
        return { valid: false, error: 'يجب اختيار عدد صحيح لإجابة التمرين.' };
      }
      if (!learnedSet.has(num) || !spec.allowedNumbers.includes(num)) {
        return {
          valid: false,
          error: 'الرقم المرسل خارج نطاق الأرقام المتعلمة لهذا اليوم.',
        };
      }
      if (num !== spec.correctNumber && !firstWrongFeedback) {
        firstWrongFeedback =
          spec.kind === 'count_and_choose'
            ? 'عدّ العناصر مرة أخرى بعناية ثم اختر الرقم الصحيح.'
            : `انتبه لشكل الرقم المطلوب (${spec.correctNumber}) وحاول مرة أخرى.`;
      }
    } else if (spec.kind === 'addition_within_10') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'selectedNumber'])) {
        return {
          valid: false,
          error: 'بيانات تمرين الجمع تحتوي حقولًا غير مسموح بها.',
        };
      }
      const num = sub.selectedNumber;
      if (!isStrictInt(num) || !spec.allowedNumbers.includes(num) || num < 1 || num > 10) {
        return {
          valid: false,
          error: 'ناتج الجمع المرسل خارج النطاق المعتمد لهذا التمرين (١–١٠).',
        };
      }
      if (num !== spec.correctSum && !firstWrongFeedback) {
        firstWrongFeedback = 'أعد جمع المجموعتين معًا لإيجاد ناتج الجمع الصحيح.';
      }
    } else if (spec.kind === 'subtraction_within_10') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'selectedNumber'])) {
        return {
          valid: false,
          error: 'بيانات تمرين الطرح تحتوي حقولًا غير مسموح بها.',
        };
      }
      const num = sub.selectedNumber;
      if (!isStrictInt(num) || !spec.allowedNumbers.includes(num) || num < 1 || num > 10) {
        return {
          valid: false,
          error: 'ناتج الطرح المرسل خارج النطاق المعتمد لهذا التمرين (١–١٠).',
        };
      }
      if (num !== spec.correctDifference && !firstWrongFeedback) {
        firstWrongFeedback = 'احسب ناتج الطرح بعناية وحاول مرة أخرى.';
      }
    } else if (spec.kind === 'compare_greater_smaller') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'greaterNumber', 'smallerNumber'])) {
        return {
          valid: false,
          error: 'بيانات تمرين الأكبر والأصغر تحتوي حقولًا غير مسموح بها.',
        };
      }
      const g = sub.greaterNumber;
      const s = sub.smallerNumber;
      if (!isStrictInt(g) || !isStrictInt(s)) {
        return {
          valid: false,
          error: 'يجب اختيار العدد الأكبر والعدد الأصغر كأعداد صحيحة.',
        };
      }
      if (!spec.greaterPair.includes(g) || !spec.smallerPair.includes(s)) {
        return {
          valid: false,
          error: 'الأعداد المختارة في تمرين المقارنة خارج خيارات المسألة.',
        };
      }
      if ((g !== spec.correctGreater || s !== spec.correctSmaller) && !firstWrongFeedback) {
        firstWrongFeedback = 'راجع اختيار العدد الأكبر والعدد الأصغر وحاول مجددًا.';
      }
    } else if (spec.kind === 'ordering_asc_desc') {
      if (!hasOnlyAllowedKeys(sub, ['id', 'kind', 'ascending', 'descending'])) {
        return {
          valid: false,
          error: 'بيانات تمرين الترتيب تحتوي حقولًا غير مسموح بها.',
        };
      }
      if (
        !isPermutationOf(sub.ascending, spec.ascendingItems) ||
        !isPermutationOf(sub.descending, spec.descendingItems)
      ) {
        return {
          valid: false,
          error: 'الأعداد في تمرين الترتيب التصاعدي والتنازلي غير مكتملة أو مكررة أو خارج النطاق.',
        };
      }
      if (
        (!arraysEqual(sub.ascending, spec.correctAscending) ||
          !arraysEqual(sub.descending, spec.correctDescending)) &&
        !firstWrongFeedback
      ) {
        firstWrongFeedback =
          'تحقق من الترتيب التصاعدي (من الأصغر للأكبر) والتنازلي (من الأكبر للأصغر).';
      }
    }
  }

  if (firstWrongFeedback) {
    return {
      valid: true,
      correct: false,
      badgeName: mathKey.badgeName,
      feedback: firstWrongFeedback,
    };
  }

  return {
    valid: true,
    correct: true,
    badgeName: mathKey.badgeName,
    feedback: mathKey.isSkillsPracticeDay
      ? `رائع يا بطل KG3! أتممت مهارات اليوم ${day} الخمس بنجاح`
      : `ممتاز يا بطل KG3! أتقنت درس الأرقام لليوم ${day} بنجاح`,
  };
}

export function getBadgeNameForSubject(
  subjectId: AutoGradedSubjectId | ManualSubjectId
): string {
  const day1 = SERVER_CURRICULUM_KEYS[1];
  return day1[subjectId].badgeName;
}

export function verifyAutoGradedAnswer(
  day: number,
  subjectId: AutoGradedSubjectId,
  rawAnswer: unknown,
  options?: VerifyAutoAnswerOptions
): VerifyAutoAnswerResult {
  const dayKey = SERVER_CURRICULUM_KEYS[day];
  if (!dayKey) {
    return { valid: false, error: 'اليوم المطلوب غير موجود في المنهج المعتمد.' };
  }

  if (!rawAnswer || typeof rawAnswer !== 'object' || Array.isArray(rawAnswer)) {
    return { valid: false, error: 'بيانات الإجابة غير مكتملة أو غير صالحة.' };
  }

  const answerObj = rawAnswer as Record<string, unknown>;

  if (subjectId === 'english') {
    if (options?.classroomId && isEnglishKubraClassroom(options.classroomId)) {
      return {
        valid: false,
        error:
          'مادة الإنجليزية في صفّي القطار ومملكة المرح (منهج English كبرى) تتطلب التسجيل الصوتي والمراجعة اليدوية ولا تقبل التصحيح التلقائي.',
      };
    }
    if (options?.classroomId === 'honey') {
      return verifyHoneyEnglishAnswer(day, answerObj);
    }
    if (options?.classroomId === 'ocean') {
      return verifyOceanEnglishAnswer(day, answerObj);
    }

    const rawLetter = answerObj.letter;
    if (typeof rawLetter !== 'string') {
      return { valid: false, error: 'يجب اختيار بطاقة الحرف الإنجليزي أولًا.' };
    }
    const letter = rawLetter.trim().toUpperCase();
    if (!dayKey.english.allowedLetters.includes(letter)) {
      return { valid: false, error: 'الخيار المرسل لا ينتمي لخيارات مهمة اليوم.' };
    }

    const isCorrect = letter === dayKey.english.letter;
    if (!isCorrect) {
      return {
        valid: true,
        correct: false,
        badgeName: dayKey.english.badgeName,
        feedback: `إجابة غير صحيحة، ابحث عن حرف ${dayKey.english.letter}`,
      };
    }

    return {
      valid: true,
      correct: true,
      badgeName: dayKey.english.badgeName,
      feedback: `أحسنت! ${dayKey.english.letter} مثل ${dayKey.english.word} (${dayKey.english.arabicMeaning})`,
    };
  }

  // Math validation: scoped by trusted classroomId
  if (
    options?.classroomId === 'honey' ||
    options?.classroomId === 'ocean'
  ) {
    return verifyYoungLearnersMathAnswer(day, answerObj);
  }

  if (
    options?.classroomId === 'fun' ||
    options?.classroomId === 'train'
  ) {
    return verifyKG3MathAnswer(day, answerObj, options.classroomId);
  }


  const rawNumber = answerObj.number;
  if (
    typeof rawNumber !== 'number' ||
    !Number.isInteger(rawNumber) ||
    !Number.isFinite(rawNumber)
  ) {
    return { valid: false, error: 'يجب اختيار عدد صحيح لإجابة الحساب.' };
  }

  if (rawNumber < 1 || rawNumber > 5) {
    return { valid: false, error: 'الرقم يجب أن يكون ضمن النطاق المعتمد (من 1 إلى 5).' };
  }

  if (!dayKey.math.allowedNumbers.includes(rawNumber)) {
    return { valid: false, error: 'الرقم المرسل لا ينتمي لخيارات مسألة اليوم.' };
  }

  const isCorrect = rawNumber === dayKey.math.targetNumber;
  if (!isCorrect) {
    return {
      valid: true,
      correct: false,
      badgeName: dayKey.math.badgeName,
      feedback: dayKey.math.feedbackRetry || 'حاول مرة أخرى! عدّ النجوم بعناية',
    };
  }

  return {
    valid: true,
    correct: true,
    badgeName: dayKey.math.badgeName,
    feedback: dayKey.math.feedbackSuccess || `ممتاز! الإجابة الصحيحة هي ${dayKey.math.targetNumber}`,
  };
}

export function verifyManualTaskSubmission(
  day: number,
  subjectId: ManualSubjectId,
  rawSubmission: unknown
): VerifyManualSubmissionResult {
  const dayKey = SERVER_CURRICULUM_KEYS[day];
  if (!dayKey) {
    return { valid: false, error: 'اليوم المطلوب غير موجود في المنهج المعتمد.' };
  }

  if (
    !rawSubmission ||
    typeof rawSubmission !== 'object' ||
    Array.isArray(rawSubmission)
  ) {
    return { valid: false, error: 'بيانات تسليم الواجب غير مكتملة.' };
  }

  const subObj = rawSubmission as Record<string, unknown>;
  if (subObj.confirmedComplete !== true) {
    return {
      valid: false,
      error: 'يجب تأكيد إتمام المهمة قبل الإرسال للمعلمة.',
    };
  }

  if (subjectId === 'noor') {
    const expectedCount = dayKey.noor.syllables.length;
    const rawTapped = subObj.tappedSyllables;
    if (!Array.isArray(rawTapped) || rawTapped.length < expectedCount) {
      return {
        valid: false,
        error: 'يجب الاستماع لجميع مقاطع الدرس في نور البيان وقراءتها قبل التسليم.',
      };
    }

    const seen = new Set<number>();
    for (const item of rawTapped) {
      if (
        typeof item !== 'number' ||
        !Number.isInteger(item) ||
        item < 0 ||
        item >= expectedCount
      ) {
        return {
          valid: false,
          error: 'فهرس المقطع الصوتي غير صالح لدرس اليوم.',
        };
      }
      seen.add(item);
    }

    if (seen.size !== expectedCount) {
      return {
        valid: false,
        error: 'لم تكتمل قراءة جميع المقاطع المطلوبة لدرس اليوم.',
      };
    }

    return {
      valid: true,
      feedback: 'أحسنت يا بطل! تم إرسال قراءتك إلى المعلمة للمراجعة',
      submissionMeta: {
        kind: 'noor',
        lessonTitle: dayKey.noor.lessonTitle,
        syllableCount: expectedCount,
      },
    };
  }

  // Quran validation (Surah Al-Baqarah only: Ayah 285 in Week 1, Ayah 286 in Week 2)
  if (
    subObj.recordingMeta !== undefined ||
    subObj.recording !== undefined ||
    subObj.storagePath !== undefined ||
    subObj.objectPath !== undefined ||
    subObj.bucket !== undefined ||
    subObj.sha256 !== undefined ||
    subObj.recordingUrl !== undefined ||
    subObj.recordingDataUrl !== undefined
  ) {
    return {
      valid: false,
      error: 'لا يُسمح بإرسال بيانات أو روابط التسجيل الصوتي من المتصفح.',
    };
  }

  const rawSurahId = subObj.surahId;
  if (typeof rawSurahId !== 'string' || rawSurahId.trim() !== dayKey.quran.surahId) {
    return {
      valid: false,
      error: 'السورة المحددة غير مطابقة لورد القرآن المعتمد (سورة البقرة فقط).',
    };
  }

  const rawAyahNumber = subObj.ayahNumber;
  if (
    typeof rawAyahNumber !== 'number' ||
    !Number.isInteger(rawAyahNumber) ||
    rawAyahNumber !== dayKey.quran.ayahNumber
  ) {
    return {
      valid: false,
      error: 'رقم الآية المرسل غير مطابق لورد هذا اليوم من سورة البقرة.',
    };
  }

  if (
    subObj.ayahRange !== undefined &&
    (typeof subObj.ayahRange !== 'string' ||
      subObj.ayahRange.trim() !== dayKey.quran.ayahRange)
  ) {
    return {
      valid: false,
      error: 'نطاق الآية غير مطابق لورد هذا اليوم.',
    };
  }

  const rawMode = subObj.recitationMode;
  if (rawMode !== 'recorded') {
    return {
      valid: false,
      error:
        rawMode === 'oral_direct'
          ? 'لم يعد التسميع المباشر بدون تسجيل متاحًا؛ يجب تسجيل تلاوتك صوتيًا ورفعها بنجاح قبل إرسال واجب القرآن.'
          : 'يجب تسجيل التلاوة صوتيًا ورفعها بنجاح قبل إرسال واجب القرآن للمعلمة.',
    };
  }

  return {
    valid: true,
    feedback: 'بارك الله فيك! تم إرسال التسميع المسجل إلى المعلمة للمراجعة',
    submissionMeta: {
      kind: 'quran',
      surahId: dayKey.quran.surahId,
      surahName: dayKey.quran.surahName,
      ayahNumber: dayKey.quran.ayahNumber,
      ayahRange: dayKey.quran.ayahRange,
      recitationMode: 'recorded',
    },
  };
}

export interface SavedQuranRecordingCheckResult {
  valid: boolean;
  error?: string;
}

const ALLOWED_SAVED_AUDIO_MIME_TYPES = new Set<string>([
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/webm',
  'audio/ogg',
]);

const MAX_SAVED_RECORDING_BYTES = 4_500_000;
const MIN_SAVED_RECORDING_SECONDS = 1;
const MAX_SAVED_RECORDING_SECONDS = 180;

function isValidUploadedAtValue(rawValue: unknown): boolean {
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    return Boolean(trimmed) && !Number.isNaN(Date.parse(trimmed));
  }
  if (rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue)) {
    const obj = rawValue as Record<string, unknown>;
    if (typeof obj.toDate === 'function') {
      return true;
    }
    if (
      typeof obj.seconds === 'number' &&
      Number.isFinite(obj.seconds) &&
      obj.seconds > 0
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Authoritatively validates that a Quran submission document already persisted
 * in Firestore holds valid, ownership-bound recordingMeta produced by
 * recordings-upload.ts for the exact student, authUid, classroom, and day.
 */
export function validateSavedRecordingMeta(params: {
  submissionDocExists: boolean;
  submissionData?: Record<string, unknown>;
  expectedStudentId: string;
  expectedAuthUid: string;
  expectedClassroomId: string;
  expectedDay: number;
  expectedSubjectId: 'quran' | 'noor' | 'spelling' | 'english';
}): SavedQuranRecordingCheckResult {
  const {
    submissionDocExists,
    submissionData,
    expectedStudentId,
    expectedAuthUid,
    expectedClassroomId,
    expectedDay,
    expectedSubjectId,
  } = params;

  const subjectLabel =
    expectedSubjectId === 'spelling'
      ? 'مادة التهجي'
      : expectedSubjectId === 'noor'
      ? 'مادة نور البيان'
      : expectedSubjectId === 'english'
      ? 'مادة الإنجليزية'
      : 'مادة القرآن الكريم';
  const missingMsg =
    expectedSubjectId === 'spelling'
      ? 'يجب تسجيل قراءة درس التهجي ورفعها بنجاح قبل إرسالها للمعلمة.'
      : expectedSubjectId === 'noor'
      ? 'يجب تسجيل قراءة درس نور البيان ورفعها بنجاح قبل إرسالها للمعلمة.'
      : expectedSubjectId === 'english'
      ? 'يجب تسجيل قراءة كلمات English كبرى ورفعها بنجاح قبل إرسالها للمعلمة.'
      : 'يجب تسجيل تلاوة الآية ورفعها وحفظها في السحابة أولًا قبل إرسال واجب القرآن للمعلمة.';

  if (!submissionDocExists || !submissionData) {
    return {
      valid: false,
      error: missingMsg,
    };
  }

  if (submissionData.studentId !== expectedStudentId) {
    return {
      valid: false,
      error: 'بيانات التسجيل المحفوظة لا تخص هذا الطالب.',
    };
  }

  if (submissionData.authUid !== expectedAuthUid) {
    return {
      valid: false,
      error: 'بيانات ملكية التسجيل الصوتي غير مطابقة لهوية الطالب.',
    };
  }

  if (submissionData.classroomId !== expectedClassroomId) {
    return {
      valid: false,
      error: 'بيانات الفصل في سجل التسجيل غير مطابقة للطالب.',
    };
  }

  if (submissionData.day !== expectedDay) {
    return {
      valid: false,
      error: 'التسجيل الصوتي المحفوظ لا يخص هذا اليوم.',
    };
  }

  if (submissionData.subjectId !== expectedSubjectId) {
    return {
      valid: false,
      error: `التسجيل الصوتي المحفوظ لا يخص ${subjectLabel}.`,
    };
  }

  const rawMeta = submissionData.recordingMeta;
  if (!rawMeta || typeof rawMeta !== 'object' || Array.isArray(rawMeta)) {
    return {
      valid: false,
      error:
        'لا يوجد تسجيل صوتي مرفوع ومحفوظ لهذا الواجب؛ يرجى تسجيل الصوت ورفعه أولًا.',
    };
  }

  const meta = rawMeta as Record<string, unknown>;

  const bucket = typeof meta.bucket === 'string' ? meta.bucket.trim() : '';
  if (!bucket || !/^[a-z0-9][a-z0-9_-]{1,61}[a-z0-9]$/.test(bucket)) {
    return {
      valid: false,
      error: 'بيانات حاوية حفظ التسجيل الصوتي غير صالحة.',
    };
  }

  const storagePath =
    typeof meta.storagePath === 'string' ? meta.storagePath.trim() : '';
  if (
    !storagePath ||
    storagePath.length > 512 ||
    storagePath.startsWith('/') ||
    storagePath.endsWith('/') ||
    storagePath.includes('..') ||
    storagePath.includes('\\') ||
    storagePath.includes('//') ||
    !/^[a-zA-Z0-9/_\-.]+$/.test(storagePath)
  ) {
    return {
      valid: false,
      error: 'مسار التسجيل الصوتي المحفوظ غير صالح.',
    };
  }

  const expectedPrefix = `classrooms/${expectedClassroomId}/students/${expectedStudentId}/days/day_${expectedDay}/subjects/${expectedSubjectId}/`;
  if (!storagePath.startsWith(expectedPrefix)) {
    return {
      valid: false,
      error: `مسار التسجيل الصوتي المحفوظ لا يطابق هذا الطالب أو اليوم أو ${subjectLabel}.`,
    };
  }

  const fileSegment = storagePath.slice(expectedPrefix.length);
  if (!fileSegment || fileSegment.includes('/')) {
    return {
      valid: false,
      error: 'اسم ملف التسجيل الصوتي المحفوظ غير صالح.',
    };
  }

  const rawMime = typeof meta.mimeType === 'string' ? meta.mimeType.trim() : '';
  const baseMime = rawMime.split(';')[0].trim().toLowerCase();
  if (!baseMime || !ALLOWED_SAVED_AUDIO_MIME_TYPES.has(baseMime)) {
    return {
      valid: false,
      error: 'صيغة التسجيل الصوتي المحفوظ غير صالحة.',
    };
  }

  if (
    typeof meta.sizeBytes !== 'number' ||
    !Number.isFinite(meta.sizeBytes) ||
    meta.sizeBytes <= 0 ||
    meta.sizeBytes > MAX_SAVED_RECORDING_BYTES
  ) {
    return {
      valid: false,
      error: 'حجم التسجيل الصوتي المحفوظ غير صالح.',
    };
  }

  if (
    typeof meta.durationSec !== 'number' ||
    !Number.isFinite(meta.durationSec) ||
    meta.durationSec < MIN_SAVED_RECORDING_SECONDS ||
    meta.durationSec > MAX_SAVED_RECORDING_SECONDS
  ) {
    return {
      valid: false,
      error: 'مدة التسجيل الصوتي المحفوظ غير صالحة.',
    };
  }

  const sha256 = typeof meta.sha256 === 'string' ? meta.sha256.trim() : '';
  if (!/^[a-f0-9]{64}$/i.test(sha256)) {
    return {
      valid: false,
      error: 'بصمة التحقق للتسجيل الصوتي المحفوظ غير مكتملة.',
    };
  }

  if (!isValidUploadedAtValue(meta.uploadedAt)) {
    return {
      valid: false,
      error: 'توقيت رفع التسجيل الصوتي غير صالح.',
    };
  }

  const uploadedByRole = meta.uploadedByRole;
  const uploadedByUid =
    typeof meta.uploadedByUid === 'string' ? meta.uploadedByUid.trim() : '';
  if (
    (uploadedByRole !== 'student' &&
      uploadedByRole !== 'teacher' &&
      uploadedByRole !== 'supervisor') ||
    !uploadedByUid
  ) {
    return {
      valid: false,
      error: 'بيانات رافع التسجيل الصوتي غير صالحة.',
    };
  }

  if (uploadedByRole === 'student' && uploadedByUid !== expectedAuthUid) {
    return {
      valid: false,
      error: 'التسجيل الصوتي المحفوظ مرفوع بحساب طالب آخر.',
    };
  }

  return { valid: true };
}

export function validateSavedQuranRecordingMeta(params: {
  submissionDocExists: boolean;
  submissionData?: Record<string, unknown>;
  expectedStudentId: string;
  expectedAuthUid: string;
  expectedClassroomId: string;
  expectedDay: number;
}): SavedQuranRecordingCheckResult {
  return validateSavedRecordingMeta({
    ...params,
    expectedSubjectId: 'quran',
  });
}

