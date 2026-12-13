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

const MAX_SAVED_RECORDING_BYTES = 2_500_000;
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
export function validateSavedQuranRecordingMeta(params: {
  submissionDocExists: boolean;
  submissionData?: Record<string, unknown>;
  expectedStudentId: string;
  expectedAuthUid: string;
  expectedClassroomId: string;
  expectedDay: number;
}): SavedQuranRecordingCheckResult {
  const {
    submissionDocExists,
    submissionData,
    expectedStudentId,
    expectedAuthUid,
    expectedClassroomId,
    expectedDay,
  } = params;

  if (!submissionDocExists || !submissionData) {
    return {
      valid: false,
      error:
        'يجب تسجيل تلاوة الآية ورفعها وحفظها في السحابة أولًا قبل إرسال واجب القرآن للمعلمة.',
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

  if (submissionData.subjectId !== 'quran') {
    return {
      valid: false,
      error: 'التسجيل الصوتي المحفوظ لا يخص مادة القرآن الكريم.',
    };
  }

  const rawMeta = submissionData.recordingMeta;
  if (!rawMeta || typeof rawMeta !== 'object' || Array.isArray(rawMeta)) {
    return {
      valid: false,
      error:
        'لا يوجد تسجيل صوتي مرفوع ومحفوظ لهذا الواجب؛ يرجى تسجيل التلاوة ورفعها أولًا.',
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

  const expectedPrefix = `classrooms/${expectedClassroomId}/students/${expectedStudentId}/days/day_${expectedDay}/subjects/quran/`;
  if (!storagePath.startsWith(expectedPrefix)) {
    return {
      valid: false,
      error: 'مسار التسجيل الصوتي المحفوظ لا يطابق هذا الطالب أو اليوم أو مادة القرآن.',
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
    meta.durationSec <= 0 ||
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

