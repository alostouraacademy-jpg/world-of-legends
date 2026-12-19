import type { ClassroomId } from '../types/academy';

/**
 * Noor Al-Bayan — Kubra curriculum (منهج نور البيان – كبرى)
 * Integrated inside the existing `noor` subject for KG3 classrooms (`train` and `fun`) ONLY.
 *
 * Currently implements Days 1..5 ONLY.
 * Remaining days (6..10) can be appended to `NOOR_KUBRA_DAYS` later without changing UI or services.
 */

export const NOOR_KUBRA_CLASSROOMS: readonly ClassroomId[] = ['train', 'fun'];

export const NOOR_KUBRA_IMPLEMENTED_DAYS: readonly number[] = [1, 2, 3, 4, 5];

export interface NoorKubraWordGroup {
  id: string;
  labelAr: string;
  /** Rows of individual words displayed verbatim in the exact provided order */
  wordRows: readonly (readonly string[])[];
  /** Optional multi-word reading phrases displayed verbatim beneath the word rows */
  phrases?: readonly string[];
}

export interface NoorKubraDayLesson {
  day: number;
  titleAr: string;
  shortLabelAr: string;
  groups: readonly NoorKubraWordGroup[];
}

export interface NoorKubraAudioSegment {
  /** Start offset in seconds within the single combined audio file (null until finalized) */
  startSec: number | null;
  /** End offset in seconds within the single combined audio file (null until finalized) */
  endSec: number | null;
}

export interface NoorKubraSingleAudioConfig {
  /** Final URL / public asset path of the single combined audio file covering Days 1..5 (null until supplied) */
  audioUrl: string | null;
  /** Editable segment boundaries per day inside the single audio file */
  segmentsByDay: Partial<Record<number, NoorKubraAudioSegment>>;
}

/**
 * Single combined audio file configuration for Noor Al-Bayan Kubra (Days 1..5).
 * Points to the single unsplit WAV file (`335.8s`, 24 kHz mono PCM16) with segment
 * boundaries placed inside verified dead-silence gaps between days (RMS < 10).
 * Do NOT split the audio file or insert placeholder audio / fallback TTS.
 */
export const NOOR_KUBRA_SINGLE_AUDIO: NoorKubraSingleAudioConfig = {
  audioUrl: '/assets/aistudio/_______________9605a8d3.wav',
  segmentsByDay: {
    1: { startSec: 0, endSec: 53.7 },
    2: { startSec: 53.7, endSec: 109.2 },
    3: { startSec: 109.2, endSec: 181.3 },
    4: { startSec: 181.3, endSec: 265.6 },
    5: { startSec: 265.6, endSec: 335.8 },
  },
};

export type ResolvedNoorKubraAudioSegment =
  | {
      ready: true;
      audioUrl: string;
      startSec: number;
      endSec: number;
      durationSec: number;
    }
  | {
      ready: false;
      reason: 'no_audio_file' | 'missing_timestamps';
      messageAr: string;
    };

/**
 * Resolves the playable slice for a specific day inside the single combined audio file.
 * Strictly returns `ready: true` ONLY when both `audioUrl` and valid `0 <= startSec < endSec` are configured.
 */
export function resolveNoorKubraDayAudioSegment(
  day: number,
  config: NoorKubraSingleAudioConfig = NOOR_KUBRA_SINGLE_AUDIO
): ResolvedNoorKubraAudioSegment {
  const url = typeof config.audioUrl === 'string' ? config.audioUrl.trim() : '';
  if (!url) {
    return {
      ready: false,
      reason: 'no_audio_file',
      messageAr:
        'سيتم تفعيل تشغيل صوت كلمات هذا اليوم تلقائيًا فور إضافة الملف الصوتي النهائي وتوقيت المقاطع.',
    };
  }

  const seg = config.segmentsByDay[day];
  const start = seg?.startSec;
  const end = seg?.endSec;
  if (
    typeof start !== 'number' ||
    typeof end !== 'number' ||
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    end <= start
  ) {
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
  };
}

/**
 * Approved verbatim curriculum for Days 1..5 of Noor Al-Bayan Kubra.
 * Every word, phrase, group, order, and diacritic is preserved EXACTLY as supplied.
 */
export const NOOR_KUBRA_DAYS: readonly NoorKubraDayLesson[] = [
  {
    day: 1,
    titleAr: 'نور البيان كبرى – اليوم الأول',
    shortLabelAr: 'اليوم الأول',
    groups: [
      {
        id: 'day1_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [
          ['شَفَعَ', 'زَجَرَ', 'ذَبَحَ', 'بَحَثَ'],
          ['أَسَدَ', 'أَصَلَ', 'فَرَضَ', 'قَمَعَ'],
          ['عَبَسَ', 'جَهَرَ', 'فَسَقَ', 'مَلَكَ'],
          ['رَكَعَ', 'زَرَعَ', 'وَهَبَ', 'شَكَرَ'],
          ['صَدَقَ', 'مَضَغَ', 'رَفَعَ', 'مَنَعَ'],
        ],
      },
      {
        id: 'day1_group2',
        labelAr: 'المجموعة الثانية',
        wordRows: [
          ['سَجَدَ', 'نَظَرَ', 'قَرَأَ', 'ذَكَرَ'],
          ['أَخَذَ', 'حَلَفَ', 'مَلَأَ', 'نَقَعَ'],
          ['سَأَلَ', 'صَبَرَ', 'حَصَدَ', 'نَبَتَ'],
          ['رَصَفَ', 'أَكَلَ', 'غَرَفَ', 'أَفَلَ'],
          ['طَلَبَ', 'سَقَطَ', 'مَسَكَ', 'حَرَثَ'],
        ],
      },
    ],
  },
  {
    day: 2,
    titleAr: 'نور البيان كبرى – اليوم الثاني',
    shortLabelAr: 'اليوم الثاني',
    groups: [
      {
        id: 'day2_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [
          ['قَعَدَ', 'عَكَسَ', 'سَطَحَ', 'بَسَطَ'],
          ['نَبَذَ', 'دَخَلَ', 'حَكَمَ', 'حَمَدَ'],
          ['عَصَفَ', 'غَسَلَ', 'نَشَرَ', 'بَسَطَ'],
          ['بَصَقَ', 'سَرَقَ', 'رَشَدَ', 'لَسَعَ'],
          ['فَنَبَذَ', 'فَدَخَلَ', 'وَحَكَمَ', 'فَعَدَلَ'],
        ],
      },
      {
        id: 'day2_group2',
        labelAr: 'المجموعة الثانية',
        wordRows: [
          ['أَبَقَ', 'نَزَعَ', 'بَدَأَ', 'دَأَبَ'],
          ['وَهَبَ', 'بَلَغَ', 'هَضَمَ', 'وَرَثَ'],
          ['جَمَعَ', 'طَرَحَ', 'ضَرَبَ', 'قَسَمَ'],
          ['فَحَرَثَ', 'شَعَرَ', 'فَأَكَلَ', 'خَبَزَ'],
          ['فَوَهَبَ', 'وَبَلَعَ', 'فَهَضَمَ', 'يَذَرَكَ'],
        ],
      },
    ],
  },
  {
    day: 3,
    titleAr: 'نور البيان كبرى – اليوم الثالث',
    shortLabelAr: 'اليوم الثالث',
    groups: [
      {
        id: 'day3_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [
          ['فَقَدَ', 'كَسَدَ', 'رَجَزَ', 'يَنَعَ'],
          ['نَشَأَ', 'نَهَقَ', 'وَكَزَ', 'سَفَكَ'],
          ['عَيَنَ', 'سَكَبَ', 'كَسَبَ', 'فَرَى'],
          ['فَكَذَبَ', 'فَعَطَفَ', 'فَرَجَمَ', 'فَمَسَكَ'],
        ],
        phrases: [
          'حَكَمَ وَعَدَلَ',
          'قَرَأَ وَرَكَعَ',
          'غَرَفَ وَأَكَلَ',
          'حَمَدَ وَشَكَرَ',
        ],
      },
      {
        id: 'day3_group2',
        labelAr: 'المجموعة الثانية',
        wordRows: [
          ['خَلَقَ', 'طَمَسَ', 'ظَهَرَ', 'قَفَزَ', 'حَبَسَ'],
          ['كَفَرَ', 'شَرَدَ', 'سَعَلَ', 'مَشَطَ', 'بَغَتَ'],
          ['نَقَبَ', 'حَمَدَ', 'خَمَشَ', 'فَسَدَ', 'عَوَرَ'],
          ['فَبَلَغَ', 'فَحَمَدَ', 'فَنَقَبَ', 'فَمَكَرَ', 'فَنَقَدَ'],
        ],
        phrases: [
          'سَأَلَ فَعَرَفَ',
          'سَجَدَ وَخَشَعَ',
          'حَرَثَ فَحَصَدَ',
          'جَمَعَ وَطَرَحَ',
        ],
      },
    ],
  },
  {
    day: 4,
    titleAr: 'نور البيان كبرى – اليوم الرابع',
    shortLabelAr: 'اليوم الرابع',
    groups: [
      {
        id: 'day4_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [
          ['بَغَتَ', 'حَدَثَ', 'وَعَدَ', 'سَقَفَ', 'قَرَصَ'],
          ['فَرَثَ', 'صَبَرَ', 'خَدَمَ', 'مَدَحَ', 'مَخَطَ'],
          ['بَرَعَ', 'سَمَرَ', 'بَدَلَ', 'خَرَجَ', 'صَرَفَ'],
          ['كَرَمَكَ', 'وَمَنَعَكَ', 'فَصَرَفَكَ', 'عَزَمَكَ', 'فَشَرَدَ'],
        ],
        phrases: [
          'سَأَلَ فَعَرَفَ',
          'زَرَعَ وَحَصَدَ',
          'جَلَبَ وَأَخَذَ',
          'ظَهَرَ فَلَمَعَ',
          'قَلَبَ وَعَكَسَ',
          'ذَبَحَ وَسَلَخَ فَأَكَلَ',
        ],
      },
      {
        id: 'day4_group2',
        labelAr: 'المجموعة الثانية',
        wordRows: [
          ['ضَرَبَ', 'رَصَفَ', 'سَبَحَ', 'نَهَقَ', 'ثَقَبَ'],
          ['عَوَرَ', 'قَسَمَ', 'ظَفَرَ', 'مَنَحَ', 'أَلَهَ'],
          ['تَجَرَ', 'عَرَبَ', 'شَطَرَ', 'حَجَمَ', 'غَضَبَ'],
          ['فَنَشَأَ', 'فَسَبَحَ', 'فَطَرَكَ', 'وَمَنَحَ', 'صَمَدَ'],
        ],
        phrases: [
          'عَدَلَ فَحَكَمَ',
          'ذَكَرَ وَسَأَلَ',
          'قَرَأَ وَكَتَبَ',
          'عَبَسَ وَبَسَرَ',
          'قَبَضَ وَرَبَحَ',
          'سَرَدَ فَوَضَحَ',
        ],
      },
    ],
  },
  {
    day: 5,
    titleAr: 'نور البيان كبرى – اليوم الخامس',
    shortLabelAr: 'اليوم الخامس',
    groups: [
      {
        id: 'day5_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [
          ['شَفَعَ', 'لَفَحَ', 'شَغَلَ', 'مَرَحَ', 'وَصَلَ'],
          ['دَفَعَ', 'دَمَعَ', 'رَسَمَ', 'رَسَبَ', 'قَصَدَ'],
          ['فَلَحَ', 'مَرَجَ', 'مَثَلَ', 'نَجَحَ', 'فَتَنَ'],
          ['نَحَرَ', 'رَفَعَ', 'كَشَفَ', 'وَقَرَ', 'نَزَعَ'],
          ['فَصَدَقَكَ', 'فَرَبَطَ', 'وَنَزَعَ', 'وَوَقَرَ', 'فَنَجَحَ'],
        ],
        phrases: [
          'طَلَبَ وَدَفَعَ',
          'ذَكَرَ فَفَلَحَ',
          'صَدَقَ وَصَمَدَ',
          'شَعَرَ فَرَجَعَ',
          'جَمَعَ وَقَلَبَ',
          'دَفَعَ وَصَرَفَ',
        ],
      },
      {
        id: 'day5_group2',
        labelAr: 'المجموعة الثانية',
        wordRows: [
          ['دَرَجَ', 'شَفَعَ', 'بَرَدَ', 'صَدَمَ', 'دَرَأَ'],
          ['ظَعَنَ', 'بَرَعَ', 'كَذَبَ', 'طَرَقَ', 'ثَلَبَ'],
          ['شَعَرَ', 'زَعَمَ', 'صَرَفَ', 'عَطَفَ', 'رَبَطَ'],
          ['فَبَذَلَ', 'وَزَرَعَ', 'فَعَجَنَ', 'وَبَلَغَكَ', 'فَنَزَعَ'],
        ],
        phrases: [
          'عَطَفَ وَحَمَدَ',
          'كَتَمَ وَكَذَبَ',
          'ذَبَحَ وَسَلَخَ',
          'كَذَبَ فَسَقَطَ',
          'قَصَفَ وَنَصَرَ',
          'وَقَفَ وَقَفَزَ',
        ],
      },
    ],
  },
];

export function isNoorKubraClassroom(classroomId: ClassroomId | string): boolean {
  return classroomId === 'train' || classroomId === 'fun';
}

export function getNoorKubraDayLesson(day: number): NoorKubraDayLesson | null {
  return NOOR_KUBRA_DAYS.find((item) => item.day === day) ?? null;
}

export function isNoorKubraDay(
  classroomId: ClassroomId | string,
  day: number
): boolean {
  return isNoorKubraClassroom(classroomId) && getNoorKubraDayLesson(day) !== null;
}

export function getNoorKubraWordCount(lesson: NoorKubraDayLesson): {
  wordsCount: number;
  phrasesCount: number;
  totalItems: number;
} {
  let wordsCount = 0;
  let phrasesCount = 0;
  for (const g of lesson.groups) {
    for (const row of g.wordRows) {
      wordsCount += row.length;
    }
    phrasesCount += g.phrases?.length ?? 0;
  }
  return {
    wordsCount,
    phrasesCount,
    totalItems: wordsCount + phrasesCount,
  };
}
