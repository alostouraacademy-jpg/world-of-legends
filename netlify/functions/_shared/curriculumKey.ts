/**
 * Server-only authoritative answer key for auto-graded subjects (English & Math)
 * across the 10-day curriculum of World of Legends.
 *
 * SECURITY BOUNDARY:
 * - MUST ONLY be imported by server-side Netlify Functions.
 * - NEVER import this module inside `src/` or any browser bundle.
 */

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
      targetNumber: 3,
      allowedNumbers: [2, 3, 4],
      badgeName: 'عبقري الأرقام',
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
      targetNumber: 5,
      allowedNumbers: [4, 5, 6],
      badgeName: 'عبقري الأرقام',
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
      targetNumber: 6,
      allowedNumbers: [5, 6, 7],
      badgeName: 'عبقري الأرقام',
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
      targetNumber: 7,
      allowedNumbers: [6, 7, 8],
      badgeName: 'عبقري الأرقام',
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
      targetNumber: 8,
      allowedNumbers: [7, 8, 9],
      badgeName: 'عبقري الأرقام',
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
      targetNumber: 9,
      allowedNumbers: [8, 9, 10],
      badgeName: 'عبقري الأرقام',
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
      targetNumber: 10,
      allowedNumbers: [9, 10, 8],
      badgeName: 'عبقري الأرقام',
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
      targetNumber: 11,
      allowedNumbers: [10, 11, 12],
      badgeName: 'عبقري الأرقام',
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
      targetNumber: 12,
      allowedNumbers: [10, 11, 12],
      badgeName: 'عبقري الأرقام',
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

export function getBadgeNameForSubject(
  subjectId: AutoGradedSubjectId | ManualSubjectId
): string {
  const day1 = SERVER_CURRICULUM_KEYS[1];
  return day1[subjectId].badgeName;
}

export function verifyAutoGradedAnswer(
  day: number,
  subjectId: AutoGradedSubjectId,
  rawAnswer: unknown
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

  // Math validation
  const rawNumber = answerObj.number;
  if (
    typeof rawNumber !== 'number' ||
    !Number.isInteger(rawNumber) ||
    !Number.isFinite(rawNumber)
  ) {
    return { valid: false, error: 'يجب اختيار عدد صحيح لإجابة الحساب.' };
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
      feedback: 'حاول مرة أخرى! عدّ النجوم بعناية',
    };
  }

  return {
    valid: true,
    correct: true,
    badgeName: dayKey.math.badgeName,
    feedback: `ممتاز! الإجابة الصحيحة هي ${dayKey.math.targetNumber}`,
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
  if (rawMode !== 'recorded' && rawMode !== 'oral_direct') {
    return {
      valid: false,
      error: 'يجب تحديد طريقة التسميع المعتمدة قبل الإرسال.',
    };
  }

  return {
    valid: true,
    feedback: 'بارك الله فيك! تم إرسال التسميع إلى المعلمة للمراجعة',
    submissionMeta: {
      kind: 'quran',
      surahId: dayKey.quran.surahId,
      surahName: dayKey.quran.surahName,
      ayahNumber: dayKey.quran.ayahNumber,
      ayahRange: dayKey.quran.ayahRange,
      recitationMode: rawMode,
    },
  };
}
