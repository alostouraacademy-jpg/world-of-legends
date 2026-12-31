import type { ClassroomId } from '../types/academy';

/**
 * English Kubra — CVC Words curriculum (منهج English كبرى)
 * Integrated inside the existing `english` subject strictly for KG3 classrooms:
 * `train` (القطار) and `fun` (مملكة المرح) ONLY.
 *
 * Uses a single unsplit WAV audio file (`/assets/aistudio/English_e86f2af3.wav`,
 * 111.53s, 24 kHz mono PCM16) with approved segment boundaries inside natural
 * silence gaps (RMS < 15) and 0.35–0.50s safety margins for iOS/Safari.
 */

export const ENGLISH_KUBRA_CLASSROOMS: readonly ClassroomId[] = ['train', 'fun'];

export const ENGLISH_KUBRA_IMPLEMENTED_DAYS: readonly number[] = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
];

export type EnglishKubraWordId =
  | 'cat'
  | 'map'
  | 'bag'
  | 'bed'
  | 'hen'
  | 'pen'
  | 'big'
  | 'pin'
  | 'sit'
  | 'dog'
  | 'pot'
  | 'hot'
  | 'sun'
  | 'cup'
  | 'bus'
  | 'jam'
  | 'red'
  | 'fin'
  | 'cap'
  | 'net'
  | 'lip'
  | 'van'
  | 'leg'
  | 'log'
  | 'fan'
  | 'wet'
  | 'mop'
  | 'rag'
  | 'ten'
  | 'hut';

export interface EnglishKubraWordItem {
  id: EnglishKubraWordId;
  word: string; // Uppercase approved display word
  lowercase: string;
  letters: readonly [string, string, string];
  arabicMeaning: string;
  /** Existing verified local SVG path (4 words reused from honey/ocean assets) */
  imageUrl?: string;
}

export interface EnglishKubraDayLesson {
  day: number;
  titleAr: string;
  titleEn: string;
  shortLabelAr: string;
  focusEn: string;
  focusAr: string;
  words: readonly [
    EnglishKubraWordItem,
    EnglishKubraWordItem,
    EnglishKubraWordItem,
  ];
}

export const ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL =
  '/assets/aistudio/Generated_Audio_December_19__2026_-_6_41PM_4da5ce4a.wav';
export const ENGLISH_KUBRA_DAY2_AUDIO_URL =
  '/assets/audio/english_kubra_day2_train_fun.wav';
export const ENGLISH_KUBRA_DAY3_AUDIO_URL =
  '/assets/audio/english_kubra_day3_train_fun.wav';
export const ENGLISH_KUBRA_DAY4_AUDIO_URL =
  '/assets/audio/english_kubra_day4_train_fun.wav';
export const ENGLISH_KUBRA_DAY5_AUDIO_URL =
  '/assets/audio/english_kubra_day5_phonics_train_fun.wav';
export const ENGLISH_KUBRA_DAY6_AUDIO_URL =
  '/assets/audio/english_kubra_day6_train_fun.wav';
export const ENGLISH_KUBRA_DAY7_AUDIO_URL =
  '/assets/audio/english_kubra_day7_train_fun.wav';
export const ENGLISH_KUBRA_DAY8_AUDIO_URL =
  '/assets/audio/english_kubra_day8_train_fun.wav';
export const ENGLISH_KUBRA_DAY9_AUDIO_URL =
  '/assets/audio/english_kubra_day9_train_fun.wav';
export const ENGLISH_KUBRA_DAY10_AUDIO_URL =
  '/assets/audio/english_kubra_day10_train_fun.wav';

export interface EnglishKubraAudioSegment {
  startSec?: number | null;
  endSec?: number | null;
  /** Optional audio URL overriding the default audioUrl for this specific day */
  audioUrl?: string | null;
  /** Optional classroom allowlist overriding the top-level allowedClassrooms for this day */
  allowedClassrooms?: readonly ClassroomId[];
  /** When true, plays the entire standalone file from 0s to natural end without requiring slice timestamps */
  playFullFile?: boolean;
}

export interface EnglishKubraSingleAudioConfig {
  audioUrl: string | null;
  segmentsByDay: Partial<Record<number, EnglishKubraAudioSegment>>;
  allowedClassrooms?: readonly ClassroomId[];
}

/**
 * Approved unsplit audio configuration for English Kubra:
 * - Day 1 (CAT - MAP - BAG): Train classroom ONLY (`9.09s`, 24 kHz mono PCM16, 436,364 bytes) — unchanged.
 * - Day 2 (BED - HEN - PEN): Train & Fun classrooms ONLY (`17.01s`, 24 kHz mono PCM16, 816,524 bytes) — unchanged.
 * - Day 3 (BIG - PIN - SIT): Train & Fun classrooms ONLY (`12.29s`, 24 kHz mono PCM16, 589,964 bytes) — full file from 0s to natural end (playFullFile: true).
 * - Day 4 (DOG - POT - HOT): Train & Fun classrooms ONLY (`10.74s`, 24 kHz mono PCM16, 515,564 bytes) — full file from 0s to natural end (playFullFile: true).
 * - Day 5 (SUN - CUP - BUS): Train & Fun classrooms ONLY (`11.85s`, 24 kHz mono PCM16, 568,878 bytes) — full file from 0s to natural end (playFullFile: true).
 * - Day 6 (JAM - RED - FIN): Train & Fun classrooms ONLY (`10.95s`, 24 kHz mono PCM16, 525,644 bytes) — full file from 0s to natural end (playFullFile: true).
 * - Day 7 (CAP - NET - LIP): Train & Fun classrooms ONLY (`8.68s`, 24 kHz mono PCM16, 416,684 bytes) — full file from 0s to natural end (playFullFile: true).
 * - Day 8 (VAN - LEG - LOG): Train & Fun classrooms ONLY (`13.97s`, 24 kHz mono PCM16, 670,604 bytes) — full file from 0s to natural end (playFullFile: true).
 * - Day 9 (FAN - WET - MOP): Train & Fun classrooms ONLY (`13.54s`, 24 kHz mono PCM16, 649,964 bytes) — full file from 0s to natural end (playFullFile: true).
 * - Day 10 (RAG - TEN - HUT): Train & Fun classrooms ONLY (`10.81s`, 24 kHz mono PCM16, 518,924 bytes) — full file from 0s to natural end (playFullFile: true).
 * Do NOT split, re-encode, add TTS fallback, or bind to Honey/Ocean classrooms.
 */
export const ENGLISH_KUBRA_SINGLE_AUDIO: EnglishKubraSingleAudioConfig = {
  audioUrl: ENGLISH_KUBRA_DAY1_TRAIN_AUDIO_URL,
  segmentsByDay: {
    1: { startSec: 0, endSec: 9.09 },
    2: {
      startSec: 0,
      endSec: 17.01,
      audioUrl: ENGLISH_KUBRA_DAY2_AUDIO_URL,
      allowedClassrooms: ['train', 'fun'],
    },
    3: {
      startSec: 0,
      endSec: null,
      audioUrl: ENGLISH_KUBRA_DAY3_AUDIO_URL,
      allowedClassrooms: ['train', 'fun'],
      playFullFile: true,
    },
    4: {
      startSec: 0,
      endSec: null,
      audioUrl: ENGLISH_KUBRA_DAY4_AUDIO_URL,
      allowedClassrooms: ['train', 'fun'],
      playFullFile: true,
    },
    5: {
      startSec: 0,
      endSec: null,
      audioUrl: ENGLISH_KUBRA_DAY5_AUDIO_URL,
      allowedClassrooms: ['train', 'fun'],
      playFullFile: true,
    },
    6: {
      startSec: 0,
      endSec: null,
      audioUrl: ENGLISH_KUBRA_DAY6_AUDIO_URL,
      allowedClassrooms: ['train', 'fun'],
      playFullFile: true,
    },
    7: {
      startSec: 0,
      endSec: null,
      audioUrl: ENGLISH_KUBRA_DAY7_AUDIO_URL,
      allowedClassrooms: ['train', 'fun'],
      playFullFile: true,
    },
    8: {
      startSec: 0,
      endSec: null,
      audioUrl: ENGLISH_KUBRA_DAY8_AUDIO_URL,
      allowedClassrooms: ['train', 'fun'],
      playFullFile: true,
    },
    9: {
      startSec: 0,
      endSec: null,
      audioUrl: ENGLISH_KUBRA_DAY9_AUDIO_URL,
      allowedClassrooms: ['train', 'fun'],
      playFullFile: true,
    },
    10: {
      startSec: 0,
      endSec: null,
      audioUrl: ENGLISH_KUBRA_DAY10_AUDIO_URL,
      allowedClassrooms: ['train', 'fun'],
      playFullFile: true,
    },
  },
  allowedClassrooms: ['train'],
};

export type ResolvedEnglishKubraAudioSegment =
  | {
      ready: true;
      audioUrl: string;
      startSec: number;
      endSec: number | null;
      durationSec: number | null;
      playFullFile?: boolean;
    }
  | {
      ready: false;
      reason: 'no_audio_file' | 'missing_timestamps';
      messageAr: string;
    };

export function resolveEnglishKubraDayAudioSegment(
  day: number,
  config: EnglishKubraSingleAudioConfig = ENGLISH_KUBRA_SINGLE_AUDIO,
  classroomId?: ClassroomId | string
): ResolvedEnglishKubraAudioSegment {
  const seg = config.segmentsByDay[day];

  if (classroomId !== undefined) {
    if (!isEnglishKubraClassroom(classroomId)) {
      return {
        ready: false,
        reason: 'no_audio_file',
        messageAr:
          'سيتم تفعيل تشغيل صوت كلمات هذا اليوم تلقائيًا فور ربط الملف الصوتي الخاص بهذا الفصل.',
      };
    }

    const effectiveAllowedClassrooms =
      seg && Array.isArray(seg.allowedClassrooms)
        ? seg.allowedClassrooms
        : config.allowedClassrooms;

    if (
      Array.isArray(effectiveAllowedClassrooms) &&
      !effectiveAllowedClassrooms.includes(classroomId as ClassroomId)
    ) {
      return {
        ready: false,
        reason: 'no_audio_file',
        messageAr:
          'سيتم تفعيل تشغيل صوت كلمات هذا اليوم تلقائيًا فور ربط الملف الصوتي الخاص بهذا الفصل.',
      };
    }
  }

  const dedicatedUrl =
    typeof seg?.audioUrl === 'string' && seg.audioUrl.trim()
      ? seg.audioUrl.trim()
      : '';
  const url =
    dedicatedUrl ||
    (typeof config.audioUrl === 'string' ? config.audioUrl.trim() : '');
  if (!url) {
    return {
      ready: false,
      reason: 'no_audio_file',
      messageAr:
        'سيتم تفعيل تشغيل صوت كلمات هذا اليوم تلقائيًا فور ربط الملف الصوتي النهائي وتوقيت المقاطع.',
    };
  }

  const start = seg?.startSec;
  const end = seg?.endSec;
  const hasExplicitSlice =
    typeof start === 'number' &&
    typeof end === 'number' &&
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    start >= 0 &&
    end > start;

  if (seg?.playFullFile === true || (dedicatedUrl && !hasExplicitSlice)) {
    return {
      ready: true,
      audioUrl: url,
      startSec: 0,
      endSec: null,
      durationSec: null,
      playFullFile: true,
    };
  }

  if (!hasExplicitSlice) {
    return {
      ready: false,
      reason: 'missing_timestamps',
      messageAr:
        'تم تجهيز ربط الملف الصوتي وبانتظار تحديد توقيت بداية ونهاية مقطع هذا اليوم.',
    };
  }

  return {
    ready: true,
    audioUrl: url,
    startSec: start,
    endSec: end,
    durationSec: Number((end - start).toFixed(3)),
    playFullFile: false,
  };
}

/**
 * Approved final 10-day CVC curriculum for English Kubra (Train & Fun KG3).
 * Day 3 uses BIG (never the replaced word).
 */
export const ENGLISH_KUBRA_DAYS: readonly EnglishKubraDayLesson[] = [
  {
    day: 1,
    titleAr: 'English كبرى – اليوم 1 (Short A)',
    titleEn: 'Day 1 – Short A',
    shortLabelAr: 'اليوم 1',
    focusEn: 'Short A',
    focusAr: 'صوت حرف A القصير',
    words: [
      {
        id: 'cat',
        word: 'CAT',
        lowercase: 'cat',
        letters: ['C', 'A', 'T'],
        arabicMeaning: 'قطة',
        imageUrl: '/assets/english/honey/cat.svg',
      },
      {
        id: 'map',
        word: 'MAP',
        lowercase: 'map',
        letters: ['M', 'A', 'P'],
        arabicMeaning: 'خريطة',
      },
      {
        id: 'bag',
        word: 'BAG',
        lowercase: 'bag',
        letters: ['B', 'A', 'G'],
        arabicMeaning: 'حقيبة',
        imageUrl: '/assets/english/ocean/bag.svg',
      },
    ],
  },
  {
    day: 2,
    titleAr: 'English كبرى – اليوم 2 (Short E)',
    titleEn: 'Day 2 – Short E',
    shortLabelAr: 'اليوم 2',
    focusEn: 'Short E',
    focusAr: 'صوت حرف E القصير',
    words: [
      {
        id: 'bed',
        word: 'BED',
        lowercase: 'bed',
        letters: ['B', 'E', 'D'],
        arabicMeaning: 'سرير',
      },
      {
        id: 'hen',
        word: 'HEN',
        lowercase: 'hen',
        letters: ['H', 'E', 'N'],
        arabicMeaning: 'دجاجة',
      },
      {
        id: 'pen',
        word: 'PEN',
        lowercase: 'pen',
        letters: ['P', 'E', 'N'],
        arabicMeaning: 'قلم',
      },
    ],
  },
  {
    day: 3,
    titleAr: 'English كبرى – اليوم 3 (Short I)',
    titleEn: 'Day 3 – Short I',
    shortLabelAr: 'اليوم 3',
    focusEn: 'Short I',
    focusAr: 'صوت حرف I القصير',
    words: [
      {
        id: 'big',
        word: 'BIG',
        lowercase: 'big',
        letters: ['B', 'I', 'G'],
        arabicMeaning: 'كبير',
      },
      {
        id: 'pin',
        word: 'PIN',
        lowercase: 'pin',
        letters: ['P', 'I', 'N'],
        arabicMeaning: 'دبوس',
      },
      {
        id: 'sit',
        word: 'SIT',
        lowercase: 'sit',
        letters: ['S', 'I', 'T'],
        arabicMeaning: 'يجلس',
      },
    ],
  },
  {
    day: 4,
    titleAr: 'English كبرى – اليوم 4 (Short O)',
    titleEn: 'Day 4 – Short O',
    shortLabelAr: 'اليوم 4',
    focusEn: 'Short O',
    focusAr: 'صوت حرف O القصير',
    words: [
      {
        id: 'dog',
        word: 'DOG',
        lowercase: 'dog',
        letters: ['D', 'O', 'G'],
        arabicMeaning: 'كلب',
        imageUrl: '/assets/english/honey/dog.svg',
      },
      {
        id: 'pot',
        word: 'POT',
        lowercase: 'pot',
        letters: ['P', 'O', 'T'],
        arabicMeaning: 'قدر',
      },
      {
        id: 'hot',
        word: 'HOT',
        lowercase: 'hot',
        letters: ['H', 'O', 'T'],
        arabicMeaning: 'ساخن',
      },
    ],
  },
  {
    day: 5,
    titleAr: 'English كبرى – اليوم 5 (Short U)',
    titleEn: 'Day 5 – Short U',
    shortLabelAr: 'اليوم 5',
    focusEn: 'Short U',
    focusAr: 'صوت حرف U القصير',
    words: [
      {
        id: 'sun',
        word: 'SUN',
        lowercase: 'sun',
        letters: ['S', 'U', 'N'],
        arabicMeaning: 'شمس',
      },
      {
        id: 'cup',
        word: 'CUP',
        lowercase: 'cup',
        letters: ['C', 'U', 'P'],
        arabicMeaning: 'كوب',
      },
      {
        id: 'bus',
        word: 'BUS',
        lowercase: 'bus',
        letters: ['B', 'U', 'S'],
        arabicMeaning: 'حافلة',
      },
    ],
  },
  {
    day: 6,
    titleAr: 'English كبرى – اليوم 6 (Mixed Vowels)',
    titleEn: 'Day 6 – Mixed Vowels',
    shortLabelAr: 'اليوم 6',
    focusEn: 'Mixed Vowels',
    focusAr: 'أصوات العلة المختلطة',
    words: [
      {
        id: 'jam',
        word: 'JAM',
        lowercase: 'jam',
        letters: ['J', 'A', 'M'],
        arabicMeaning: 'مربى',
      },
      {
        id: 'red',
        word: 'RED',
        lowercase: 'red',
        letters: ['R', 'E', 'D'],
        arabicMeaning: 'أحمر',
      },
      {
        id: 'fin',
        word: 'FIN',
        lowercase: 'fin',
        letters: ['F', 'I', 'N'],
        arabicMeaning: 'زعنفة',
      },
    ],
  },
  {
    day: 7,
    titleAr: 'English كبرى – اليوم 7 (Mixed Vowels)',
    titleEn: 'Day 7 – Mixed Vowels',
    shortLabelAr: 'اليوم 7',
    focusEn: 'Mixed Vowels',
    focusAr: 'أصوات العلة المختلطة',
    words: [
      {
        id: 'cap',
        word: 'CAP',
        lowercase: 'cap',
        letters: ['C', 'A', 'P'],
        arabicMeaning: 'قبعة',
      },
      {
        id: 'net',
        word: 'NET',
        lowercase: 'net',
        letters: ['N', 'E', 'T'],
        arabicMeaning: 'شبكة',
      },
      {
        id: 'lip',
        word: 'LIP',
        lowercase: 'lip',
        letters: ['L', 'I', 'P'],
        arabicMeaning: 'شفة',
      },
    ],
  },
  {
    day: 8,
    titleAr: 'English كبرى – اليوم 8 (Mixed Vowels)',
    titleEn: 'Day 8 – Mixed Vowels',
    shortLabelAr: 'اليوم 8',
    focusEn: 'Mixed Vowels',
    focusAr: 'أصوات العلة المختلطة',
    words: [
      {
        id: 'van',
        word: 'VAN',
        lowercase: 'van',
        letters: ['V', 'A', 'N'],
        arabicMeaning: 'شاحنة صغيرة',
      },
      {
        id: 'leg',
        word: 'LEG',
        lowercase: 'leg',
        letters: ['L', 'E', 'G'],
        arabicMeaning: 'ساق',
      },
      {
        id: 'log',
        word: 'LOG',
        lowercase: 'log',
        letters: ['L', 'O', 'G'],
        arabicMeaning: 'جذع خشب',
      },
    ],
  },
  {
    day: 9,
    titleAr: 'English كبرى – اليوم 9 (Mixed Vowels)',
    titleEn: 'Day 9 – Mixed Vowels',
    shortLabelAr: 'اليوم 9',
    focusEn: 'Mixed Vowels',
    focusAr: 'أصوات العلة المختلطة',
    words: [
      {
        id: 'fan',
        word: 'FAN',
        lowercase: 'fan',
        letters: ['F', 'A', 'N'],
        arabicMeaning: 'مروحة',
        imageUrl: '/assets/english/honey/fan.svg',
      },
      {
        id: 'wet',
        word: 'WET',
        lowercase: 'wet',
        letters: ['W', 'E', 'T'],
        arabicMeaning: 'مبلل',
      },
      {
        id: 'mop',
        word: 'MOP',
        lowercase: 'mop',
        letters: ['M', 'O', 'P'],
        arabicMeaning: 'ممسحة',
      },
    ],
  },
  {
    day: 10,
    titleAr: 'English كبرى – اليوم 10 (Mixed Vowels)',
    titleEn: 'Day 10 – Mixed Vowels',
    shortLabelAr: 'اليوم 10',
    focusEn: 'Mixed Vowels',
    focusAr: 'أصوات العلة المختلطة',
    words: [
      {
        id: 'rag',
        word: 'RAG',
        lowercase: 'rag',
        letters: ['R', 'A', 'G'],
        arabicMeaning: 'قطعة قماش',
      },
      {
        id: 'ten',
        word: 'TEN',
        lowercase: 'ten',
        letters: ['T', 'E', 'N'],
        arabicMeaning: 'عشرة',
      },
      {
        id: 'hut',
        word: 'HUT',
        lowercase: 'hut',
        letters: ['H', 'U', 'T'],
        arabicMeaning: 'كوخ',
      },
    ],
  },
];

export function isEnglishKubraClassroom(
  classroomId: ClassroomId | string
): boolean {
  return classroomId === 'train' || classroomId === 'fun';
}

export function getEnglishKubraDayLesson(
  day: number
): EnglishKubraDayLesson | null {
  return ENGLISH_KUBRA_DAYS.find((item) => item.day === day) ?? null;
}

export function isEnglishKubraDay(
  classroomId: ClassroomId | string,
  day: number
): boolean {
  return (
    isEnglishKubraClassroom(classroomId) && getEnglishKubraDayLesson(day) !== null
  );
}
