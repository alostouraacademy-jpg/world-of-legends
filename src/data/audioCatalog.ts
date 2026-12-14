import { BUILDINGS, TEN_DAY_CURRICULUM, toArabicDigits } from './academyData';
import type { BuildingId } from '../types/academy';

export type AudioChannel = 'quran' | 'guide' | 'arabic_lesson' | 'sfx';

export type AudioAvailability = 'available' | 'missing';

export type AudioRuntimeFallback =
  | 'none'
  | 'speech_synthesis_ar'
  | 'web_audio_procedural';

export interface AudioCatalogEntry {
  key: string;
  channel: AudioChannel;
  expectedPath: string;
  format: 'mp3' | 'm4a';
  availability: AudioAvailability;
  runtimeFallback: AudioRuntimeFallback;
  label: string;
  scriptText?: string;
  day?: number;
  dayRange?: readonly [number, number];
  buildingId?: BuildingId;
}

function padTwo(num: number): string {
  return String(num).padStart(2, '0');
}

// 1. Quran Recitation Channel — Sheikh Muhammad Siddiq Al-Minshawi ONLY
// Approved scope: Surah Al-Baqarah Ayah 285 (Week 1: Days 1-5) & Ayah 286 with Ayah 285 review (Week 2: Days 6-10)
const QURAN_CATALOG: AudioCatalogEntry[] = [
  {
    key: 'minshawi_baqarah_285',
    channel: 'quran',
    expectedPath: 'assets/aistudio/______________eaef6305.m4a',
    format: 'm4a',
    availability: 'available',
    runtimeFallback: 'none',
    label: 'تلاوة الشيخ محمد صديق المنشاوي — سورة البقرة (الآية ٢٨٥)',
    dayRange: [1, 5],
  },
  {
    key: 'minshawi_baqarah_286',
    channel: 'quran',
    expectedPath: 'assets/aistudio/quran_week2_compressed_7263fd2b.m4a',
    format: 'm4a',
    availability: 'available',
    runtimeFallback: 'none',
    label: 'تلاوة الشيخ محمد صديق المنشاوي — سورة البقرة (الآية ٢٨٦ مع مراجعة الآية ٢٨٥)',
    dayRange: [6, 10],
  },
];

// 2. Guide Channel — Warm, child-friendly female Arabic voice (welcome, instructions, encouragement, completion)
const BUILDING_WELCOME_ENTRIES: AudioCatalogEntry[] = (
  Object.keys(BUILDINGS) as BuildingId[]
).map((buildingId) => {
  const building = BUILDINGS[buildingId];
  return {
    key: `guide_welcome_${buildingId}`,
    channel: 'guide',
    expectedPath: `guide/welcome_${buildingId}.mp3`,
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: `ترحيب دخول ${building.name}`,
    scriptText: `مرحبًا بك في ${building.name}`,
    buildingId,
  };
});

const GUIDE_CATALOG: AudioCatalogEntry[] = [
  {
    key: 'guide_welcome_academy',
    channel: 'guide',
    expectedPath: 'guide/welcome_academy.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'ترحيب الدخول العام للأكاديمية',
    scriptText: 'أَهْلًا وَمَرْحَبًا، فِي أَكَادِيمِيَّةِ الْأُسْطُورَةِ الْعَالَمِيَّةِ!',
  },
  {
    key: 'guide_welcome_explore',
    channel: 'guide',
    expectedPath: 'guide/welcome_explore.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'ترحيب بداية استكشاف المدينة',
    scriptText: 'مرحبًا يا بطل، هيا نستكشف المدينة!',
  },
  ...BUILDING_WELCOME_ENTRIES,
  {
    key: 'guide_instr_english',
    channel: 'guide',
    expectedPath: 'guide/instr_english.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تعليمات نشاط برج اللغات (الإنجليزية)',
    scriptText: 'اِخْتَرِ الْبِطَاقَةَ الصَّحِيحَةَ الَّتِي تَبْدَأُ بِحَرْفِ الْيَوْمِ.',
    buildingId: 'languages_tower',
  },
  {
    key: 'guide_instr_noor',
    channel: 'guide',
    expectedPath: 'guide/instr_noor.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تعليمات نشاط بيت القراءة (نور البيان)',
    scriptText: 'اضْغَطْ عَلَى كُلِّ مَقْطَعٍ لِسَمَاعِهِ، وَقِرَاءَتِهِ بِصَوْتٍ عَالٍ، ثُمَّ أَرْسِلِ الْإِنْجَازَ إِلَى الْمُعَلِّمَةِ.',
    buildingId: 'reading_house',
  },
  {
    key: 'guide_instr_quran',
    channel: 'guide',
    expectedPath: 'guide/instr_quran.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تعليمات نشاط قبة النور (القرآن الكريم)',
    scriptText: 'اسْتَمِعْ لِتِلَاوَةِ الشَّيْخِ الْمِنْشَاوِيِّ الْهَادِئَةِ، وَسَجِّلِ التَّسْمِيعَ الْيَوْمِيَّ.',
    buildingId: 'dome_of_light',
  },
  {
    key: 'guide_instr_math',
    channel: 'guide',
    expectedPath: 'guide/instr_math.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تعليمات نشاط مدينة الأرقام (الحساب)',
    scriptText: 'عُدَّ النُّجُومَ بِعِنَايَةٍ، ثُمَّ اخْتَرْ الْإِجَابَةَ الصَّحِيحَةَ.',
    buildingId: 'numbers_city',
  },
  {
    key: 'guide_instr_explore',
    channel: 'guide',
    expectedPath: 'guide/instr_explore.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'إرشاد التجول في المدينة',
    scriptText:
      'يمكنك المشي بحرية في المدينة والدخول إلى أي مبنى عند الاقتراب من حلقته المضيئة',
  },
  {
    key: 'guide_encourage_correct',
    channel: 'guide',
    expectedPath: 'guide/encourage_correct.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تشجيع الإجابة الصحيحة',
    scriptText: 'إِجَابَةٌ صَحِيحَةٌ! رَائِعٌ جِدًّا!',
  },
  {
    key: 'guide_encourage_try_again',
    channel: 'guide',
    expectedPath: 'guide/encourage_try_again.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تشجيع المحاولة مجددًا',
    scriptText: 'مُحَاوَلَةٌ طَيِّبَةٌ! حَاوِلْ مَرَّةً أُخْرَى.',
  },
  {
    key: 'guide_encourage_count_carefully',
    channel: 'guide',
    expectedPath: 'guide/encourage_count_carefully.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تشجيع العدّ بعناية في الحساب',
    scriptText: 'حَاوِلْ مَرَّةً أُخْرَى! عُدَّ النُّجُومَ بِعِنَايَةٍ.',
    buildingId: 'numbers_city',
  },
  {
    key: 'guide_done_noor_sent',
    channel: 'guide',
    expectedPath: 'guide/done_noor_sent.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'رسالة إرسال واجب نور البيان للمعلمة',
    scriptText: 'عَمَلٌ رَائِعٌ! تَمَّ إِرْسَالُ الْقِرَاءَةِ إِلَى الْمُعَلِّمَةِ بِنَجَاحٍ.',
    buildingId: 'reading_house',
  },
  {
    key: 'guide_done_quran_sent',
    channel: 'guide',
    expectedPath: 'guide/done_quran_sent.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'رسالة إرسال تسميع القرآن للمعلمة',
    scriptText: 'بَارَكَ اللَّهُ فِي هَذَا الْإِنْجَازِ! تَمَّ إِرْسَالُ التَّسْمِيعِ إِلَى الْمُعَلِّمَةِ سَارَةَ الْحَامِدِ.',
    buildingId: 'dome_of_light',
  },
  {
    key: 'guide_done_task_approved',
    channel: 'guide',
    expectedPath: 'guide/done_task_approved.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'رسالة إتمام واجب اليوم',
    scriptText: 'مَا شَاءَ اللَّهُ! تَمَّ إِنْجَازُ وَاجِبِ الْيَوْمِ بِنَجَاحٍ.',
  },
];

// 3. Arabic Lesson Channel — Noor Al-Bayan (titles, sample words, syllables) & Math (questions, numbers)
const NOOR_LESSON_ENTRIES: AudioCatalogEntry[] = TEN_DAY_CURRICULUM.flatMap(
  (item) => {
    const dayPad = padTwo(item.day);
    const dayArabic = toArabicDigits(item.day);

    const titleEntry: AudioCatalogEntry = {
      key: getNoorTitleKey(item.day),
      channel: 'arabic_lesson',
      expectedPath: `arabic_lesson/noor_day${dayPad}_title.mp3`,
      format: 'mp3',
      availability: 'missing',
      runtimeFallback: 'speech_synthesis_ar',
      label: `عنوان درس نور البيان — اليوم ${dayArabic}`,
      scriptText: item.noor.lessonTitle,
      day: item.day,
      buildingId: 'reading_house',
    };

    const wordEntry: AudioCatalogEntry = {
      key: getNoorWordKey(item.day),
      channel: 'arabic_lesson',
      expectedPath: `arabic_lesson/noor_day${dayPad}_word.mp3`,
      format: 'mp3',
      availability: 'missing',
      runtimeFallback: 'speech_synthesis_ar',
      label: `مثال القراءة (نور البيان) — اليوم ${dayArabic}`,
      scriptText: item.noor.sampleWord,
      day: item.day,
      buildingId: 'reading_house',
    };

    const syllableEntries: AudioCatalogEntry[] = item.noor.syllables.map(
      (syllable, idx) => ({
        key: getNoorSyllableKey(item.day, idx),
        channel: 'arabic_lesson',
        expectedPath: `arabic_lesson/noor_day${dayPad}_syl_${padTwo(idx + 1)}.mp3`,
        format: 'mp3',
        availability: 'missing',
        runtimeFallback: 'speech_synthesis_ar',
        label: `مقطع نور البيان (${syllable}) — اليوم ${dayArabic}`,
        scriptText: syllable,
        day: item.day,
        buildingId: 'reading_house',
      })
    );

    return [titleEntry, wordEntry, ...syllableEntries];
  }
);

const MATH_QUESTION_ENTRIES: AudioCatalogEntry[] = TEN_DAY_CURRICULUM.map(
  (item) => {
    const dayPad = padTwo(item.day);
    const dayArabic = toArabicDigits(item.day);
    return {
      key: getMathQuestionKey(item.day),
      channel: 'arabic_lesson',
      expectedPath: `arabic_lesson/math_day${dayPad}_question.mp3`,
      format: 'mp3',
      availability: 'missing',
      runtimeFallback: 'speech_synthesis_ar',
      label: `سؤال الحساب — اليوم ${dayArabic}`,
      scriptText: item.math.question,
      day: item.day,
      buildingId: 'numbers_city',
    };
  }
);

const MATH_NUMBER_VALUES = Array.from(
  new Set(TEN_DAY_CURRICULUM.map((item) => item.math.targetNumber))
).sort((a, b) => a - b);

const MATH_NUMBER_ENTRIES: AudioCatalogEntry[] = MATH_NUMBER_VALUES.map(
  (num) => ({
    key: getMathNumberKey(num),
    channel: 'arabic_lesson',
    expectedPath: `arabic_lesson/math_num_${padTwo(num)}.mp3`,
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'speech_synthesis_ar',
    label: `نطق نتيجة الحساب (${toArabicDigits(num)})`,
    scriptText: `إِجَابَةٌ صَحِيحَةٌ! رَائِعٌ جِدًّا: ${toArabicDigits(num)}.`,
    buildingId: 'numbers_city',
  })
);

const ARABIC_LESSON_CATALOG: AudioCatalogEntry[] = [
  ...NOOR_LESSON_ENTRIES,
  ...MATH_QUESTION_ENTRIES,
  ...MATH_NUMBER_ENTRIES,
];

// 4. SFX Channel — Interactive UI and feedback sound effects
// Static recorded files are not present yet (missing); Web Audio API generates procedural tones at runtime.
const SFX_CATALOG: AudioCatalogEntry[] = [
  {
    key: 'sfx_click',
    channel: 'sfx',
    expectedPath: 'sfx/click.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'web_audio_procedural',
    label: 'مؤثر النقر والتنقل',
  },
  {
    key: 'sfx_success',
    channel: 'sfx',
    expectedPath: 'sfx/success.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'web_audio_procedural',
    label: 'مؤثر الإنجاز وإرسال الواجب',
  },
  {
    key: 'sfx_celebration',
    channel: 'sfx',
    expectedPath: 'sfx/celebration.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'web_audio_procedural',
    label: 'مؤثر الاحتفال بالإجابة الصحيحة',
  },
  {
    key: 'sfx_quran_chime',
    channel: 'sfx',
    expectedPath: 'sfx/quran_chime.mp3',
    format: 'mp3',
    availability: 'missing',
    runtimeFallback: 'web_audio_procedural',
    label: 'نغمة التمهيد الهادئة قبل الآية',
    buildingId: 'dome_of_light',
  },
];

export const AUDIO_CATALOG: readonly AudioCatalogEntry[] = [
  ...QURAN_CATALOG,
  ...GUIDE_CATALOG,
  ...ARABIC_LESSON_CATALOG,
  ...SFX_CATALOG,
];

export const AUDIO_CATALOG_MAP: Readonly<Record<string, AudioCatalogEntry>> =
  Object.freeze(
    Object.fromEntries(AUDIO_CATALOG.map((entry) => [entry.key, entry]))
  );

export function getNoorTitleKey(day: number): string {
  return `noor_day${padTwo(day)}_title`;
}

export function getNoorWordKey(day: number): string {
  return `noor_day${padTwo(day)}_word`;
}

export function getNoorSyllableKey(day: number, syllableIndex: number): string {
  return `noor_day${padTwo(day)}_syl_${padTwo(syllableIndex + 1)}`;
}

export function getMathQuestionKey(day: number): string {
  return `math_day${padTwo(day)}_question`;
}

export function getMathNumberKey(num: number): string {
  return `math_num_${padTwo(num)}`;
}

export function getAudioCatalogEntry(
  key: string
): AudioCatalogEntry | undefined {
  return AUDIO_CATALOG_MAP[key];
}

export function getAudioCatalogByChannel(
  channel: AudioChannel
): readonly AudioCatalogEntry[] {
  return AUDIO_CATALOG.filter((entry) => entry.channel === channel);
}

export interface AudioChannelStats {
  total: number;
  available: number;
  missing: number;
}

export type AudioCatalogStats = Record<AudioChannel, AudioChannelStats> & {
  overall: AudioChannelStats;
};

export function getAudioCatalogStats(): AudioCatalogStats {
  const init = (): AudioChannelStats => ({ total: 0, available: 0, missing: 0 });
  const stats: AudioCatalogStats = {
    quran: init(),
    guide: init(),
    arabic_lesson: init(),
    sfx: init(),
    overall: init(),
  };

  for (const entry of AUDIO_CATALOG) {
    stats[entry.channel].total++;
    stats.overall.total++;
    if (entry.availability === 'available') {
      stats[entry.channel].available++;
      stats.overall.available++;
    } else {
      stats[entry.channel].missing++;
      stats.overall.missing++;
    }
  }

  return stats;
}
