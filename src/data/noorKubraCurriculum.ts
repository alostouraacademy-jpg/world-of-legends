import type { ClassroomId } from '../types/academy';

/**
 * Noor Al-Bayan — Kubra curriculum (منهج نور البيان – كبرى)
 * Integrated inside the existing `noor` subject for KG3 classrooms (`train` and `fun`) ONLY.
 *
 * Currently implements Days 1..10.
 */

export const NOOR_KUBRA_CLASSROOMS: readonly ClassroomId[] = ['train', 'fun'];

export const NOOR_KUBRA_IMPLEMENTED_DAYS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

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

export const NOOR_KUBRA_COMBINED_AUDIO_URL = '/assets/aistudio/_______________9605a8d3.wav';
export const NOOR_KUBRA_DAY2_AUDIO_URL = '/assets/audio/noor_kubra_day2.wav';
export const NOOR_KUBRA_DAY3_AUDIO_URL = '/assets/audio/noor_kubra_day3.wav';
export const NOOR_KUBRA_DAY4_AUDIO_URL = '/assets/audio/noor_kubra_day4.wav';
export const NOOR_KUBRA_DAY5_AUDIO_URL = '/assets/audio/noor_kubra_day5.wav';
export const NOOR_KUBRA_DAY6_AUDIO_URL = '/assets/audio/noor_kubra_day6_phrases.wav';
export const NOOR_KUBRA_DAY7_AUDIO_URL = '/assets/audio/noor_kubra_day7.wav';
export const NOOR_KUBRA_DAY8_AUDIO_URL = '/assets/audio/noor_kubra_day8.wav';
export const NOOR_KUBRA_DAY9_AUDIO_URL = '/assets/audio/noor_kubra_day9.wav';
export const NOOR_KUBRA_DAY10_AUDIO_URL = '/assets/audio/noor_kubra_day10.wav';

export interface NoorKubraAudioSegment {
  /** Start offset in seconds within the audio file (null or 0 for standalone full-file playback) */
  startSec?: number | null;
  /** End offset in seconds within the audio file (null to play until natural end of file) */
  endSec?: number | null;
  /** Optional audio URL overriding the default combined audioUrl for this day */
  audioUrl?: string | null;
  /** When true, plays the entire audio file from 0s to natural end without requiring segment timestamps */
  playFullFile?: boolean;
}

export interface NoorKubraSingleAudioConfig {
  /** Final URL / public asset path of the default combined audio file covering Days 1..5 (null until supplied) */
  audioUrl: string | null;
  /** Editable segment boundaries per day inside the audio file(s) */
  segmentsByDay: Partial<Record<number, NoorKubraAudioSegment>>;
  /** Optional per-day dedicated audio URLs */
  dayAudioUrls?: Partial<Record<number, string>>;
}

/**
 * Audio configuration for Noor Al-Bayan Kubra (Days 1..10) for Fun and Train classrooms.
 * - Day 2 uses the standalone recording (/assets/audio/noor_kubra_day2.wav, 6.15s, 24 kHz mono PCM16)
 *   from beginning to end (0s to 6.15s) matching words: قَعَدَ — عَكَسَ — سَطَحَ — بَسَطَ — نَبَذَ.
 * - Day 3 uses the standalone recording (/assets/audio/noor_kubra_day3.wav, 7.46s, 24 kHz mono PCM16)
 *   in full from 0s to natural end (playFullFile: true) matching words: فَقَدَ — كَسَدَ — رَجَزَ — يَنَعَ — نَشَأَ.
 * - Day 4 uses the standalone recording (/assets/audio/noor_kubra_day4.wav, 5.35s, 24 kHz mono PCM16)
 *   in full from 0s to natural end (playFullFile: true) matching words: بَغَتَ — حَدَثَ — وَعَدَ — سَقَفَ — قَرَصَ.
 * - Day 5 uses the standalone recording (/assets/audio/noor_kubra_day5.wav, 7.62s, 24 kHz mono PCM16)
 *   in full from 0s to natural end (playFullFile: true) matching words: شَفَعَ — لَفَحَ — شَغَلَ — مَرَحَ — وَصَلَ.
 * - Day 6 uses the standalone recording (/assets/audio/noor_kubra_day6_phrases.wav, 11.24s, 24 kHz mono PCM16)
 *   in full from 0s to natural end (playFullFile: true) matching phrases: حَكَمَ وَعَدَلَ — قَرَأَ وَرَكَعَ — سَجَدَ وَخَشَعَ — زَرَعَ وَحَصَدَ — قَرَأَ وَكَتَبَ.
 * - Day 7 uses the standalone recording (/assets/audio/noor_kubra_day7.wav, 8.83s, 24 kHz mono PCM16)
 *   in full from 0s to natural end (playFullFile: true) matching words: فَكَذَبَ — فَعَطَفَ — فَرَجَمَ — فَمَسَكَ — فَتَرَكَ.
 * - Day 8 uses the standalone recording (/assets/audio/noor_kubra_day8.wav, 5.81s, 24 kHz mono PCM16)
 *   in full from 0s to natural end (playFullFile: true) matching words: أَصَلَ — جَهَرَ — أَفَلَ — حَرَثَ — بَلَغَ.
 * - Day 9 uses the standalone recording (/assets/audio/noor_kubra_day9.wav, 11.17s, 24 kHz mono PCM16)
 *   in full from 0s to natural end (playFullFile: true) matching phrases: عَطَفَ وَ حَمَدَ — كَذَبَ فَسَقَطَ — كَتَمَ وَ كَذَبَ — وَقَفَ وَ قَفَزَ — ذَكَرَ فَفَلَحَ.
 * - Day 10 uses the standalone recording (/assets/audio/noor_kubra_day10.wav, 10.16s, 24 kHz mono PCM16)
 *   in full from 0s to natural end (playFullFile: true) matching phrases: ذَكَرَ فَفَلَحَ — شَعَرَ فَرَجَعَ — دَفَعَ وَصَرَفَ — صَدَقَ وَصَمَدَ.
 * - Day 1 remains mapped to the combined audio file with its verified segment boundary.
 */
export const NOOR_KUBRA_SINGLE_AUDIO: NoorKubraSingleAudioConfig = {
  audioUrl: NOOR_KUBRA_COMBINED_AUDIO_URL,
  segmentsByDay: {
    1: { startSec: 0, endSec: 10.3 },
    2: { startSec: 0, endSec: 6.15, audioUrl: NOOR_KUBRA_DAY2_AUDIO_URL },
    3: { startSec: 0, endSec: null, audioUrl: NOOR_KUBRA_DAY3_AUDIO_URL, playFullFile: true },
    4: { startSec: 0, endSec: null, audioUrl: NOOR_KUBRA_DAY4_AUDIO_URL, playFullFile: true },
    5: { startSec: 0, endSec: null, audioUrl: NOOR_KUBRA_DAY5_AUDIO_URL, playFullFile: true },
    6: { startSec: 0, endSec: null, audioUrl: NOOR_KUBRA_DAY6_AUDIO_URL, playFullFile: true },
    7: { startSec: 0, endSec: null, audioUrl: NOOR_KUBRA_DAY7_AUDIO_URL, playFullFile: true },
    8: { startSec: 0, endSec: null, audioUrl: NOOR_KUBRA_DAY8_AUDIO_URL, playFullFile: true },
    9: { startSec: 0, endSec: null, audioUrl: NOOR_KUBRA_DAY9_AUDIO_URL, playFullFile: true },
    10: { startSec: 0, endSec: null, audioUrl: NOOR_KUBRA_DAY10_AUDIO_URL, playFullFile: true },
  },
  dayAudioUrls: {
    2: NOOR_KUBRA_DAY2_AUDIO_URL,
    3: NOOR_KUBRA_DAY3_AUDIO_URL,
    4: NOOR_KUBRA_DAY4_AUDIO_URL,
    5: NOOR_KUBRA_DAY5_AUDIO_URL,
    6: NOOR_KUBRA_DAY6_AUDIO_URL,
    7: NOOR_KUBRA_DAY7_AUDIO_URL,
    8: NOOR_KUBRA_DAY8_AUDIO_URL,
    9: NOOR_KUBRA_DAY9_AUDIO_URL,
    10: NOOR_KUBRA_DAY10_AUDIO_URL,
  },
};

export type ResolvedNoorKubraAudioSegment =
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

/**
 * Resolves the playable audio for a specific day inside the audio configuration.
 * - Standalone per-day files (playFullFile: true or dedicated URL without endSec) play from 0s to natural EOF.
 * - Shared combined file slices require valid `0 <= startSec < endSec`.
 * - When classroomId is specified, enforces that non-Kubra classrooms ('honey' & 'ocean') are rejected safely.
 */
export function resolveNoorKubraDayAudioSegment(
  day: number,
  config: NoorKubraSingleAudioConfig = NOOR_KUBRA_SINGLE_AUDIO,
  classroomId?: ClassroomId | string
): ResolvedNoorKubraAudioSegment {
  if (classroomId !== undefined && !isNoorKubraClassroom(classroomId)) {
    return {
      ready: false,
      reason: 'no_audio_file',
      messageAr: 'منهج نور البيان كبرى مخصص لصفّي القطار ومملكة المرح فقط.',
    };
  }

  const seg = config.segmentsByDay[day];
  const dedicatedUrl =
    typeof seg?.audioUrl === 'string' && seg.audioUrl.trim()
      ? seg.audioUrl.trim()
      : typeof config.dayAudioUrls?.[day] === 'string' &&
        config.dayAudioUrls[day]?.trim()
      ? config.dayAudioUrls[day]!.trim()
      : '';
  const url =
    dedicatedUrl ||
    (typeof config.audioUrl === 'string' ? config.audioUrl.trim() : '');

  if (!url) {
    return {
      ready: false,
      reason: 'no_audio_file',
      messageAr:
        'سيتم تفعيل تشغيل صوت كلمات هذا اليوم تلقائيًا فور إضافة الملف الصوتي النهائي وتوقيت المقاطع.',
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
 * Approved verbatim curriculum for Noor Al-Bayan Kubra with exactly the first 5 words per day.
 * All subsequent words and phrases are removed. Word order and diacritics are strictly preserved.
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
          ['شَفَعَ', 'زَجَرَ', 'ذَبَحَ', 'بَحَثَ', 'أَسَدَ'],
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
          ['قَعَدَ', 'عَكَسَ', 'سَطَحَ', 'بَسَطَ', 'نَبَذَ'],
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
          ['فَقَدَ', 'كَسَدَ', 'رَجَزَ', 'يَنَعَ', 'نَشَأَ'],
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
        ],
      },
    ],
  },
  {
    day: 6,
    titleAr: 'نور البيان كبرى – اليوم السادس',
    shortLabelAr: 'اليوم السادس',
    groups: [
      {
        id: 'day6_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [],
        phrases: [
          'حَكَمَ وَعَدَلَ',
          'قَرَأَ وَرَكَعَ',
          'سَجَدَ وَخَشَعَ',
          'زَرَعَ وَحَصَدَ',
          'قَرَأَ وَكَتَبَ',
        ],
      },
    ],
  },
  {
    day: 7,
    titleAr: 'نور البيان كبرى – اليوم السابع',
    shortLabelAr: 'اليوم السابع',
    groups: [
      {
        id: 'day7_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [
          ['فَكَذَبَ', 'فَعَطَفَ', 'فَرَجَمَ', 'فَمَسَكَ', 'فَتَرَكَ'],
        ],
      },
    ],
  },
  {
    day: 8,
    titleAr: 'نور البيان كبرى – اليوم الثامن',
    shortLabelAr: 'اليوم الثامن',
    groups: [
      {
        id: 'day8_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [
          ['أَصَلَ', 'جَهَرَ', 'أَفَلَ', 'حَرَثَ', 'بَلَغَ'],
        ],
      },
    ],
  },
  {
    day: 9,
    titleAr: 'نور البيان كبرى – اليوم التاسع',
    shortLabelAr: 'اليوم التاسع',
    groups: [
      {
        id: 'day9_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [],
        phrases: [
          'عَطَفَ وَ حَمَدَ',
          'كَذَبَ فَسَقَطَ',
          'كَتَمَ وَ كَذَبَ',
          'وَقَفَ وَ قَفَزَ',
          'ذَكَرَ فَفَلَحَ',
        ],
      },
    ],
  },
  {
    day: 10,
    titleAr: 'نور البيان كبرى – اليوم العاشر',
    shortLabelAr: 'اليوم العاشر',
    groups: [
      {
        id: 'day10_group1',
        labelAr: 'المجموعة الأولى',
        wordRows: [],
        phrases: [
          'ذَكَرَ فَفَلَحَ',
          'شَعَرَ فَرَجَعَ',
          'دَفَعَ وَصَرَفَ',
          'صَدَقَ وَصَمَدَ',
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
