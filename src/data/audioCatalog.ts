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

// 2. Guide Channel — Warm, child-friendly Arabic voice recordings for World of Legends Academy
export const NEW_VOICE_RECORDINGS_CATALOG: AudioCatalogEntry[] = [
  {
    key: 'academy_welcome',
    channel: 'guide',
    expectedPath: 'assets/audio_review/01_academy_welcome.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'الترحيب بالأكاديمية — مَرْحَبًا بِكَ فِي أَكَادِيمِيَّةِ الأُسْطُورَةِ العَالَمِيَّةِ',
    scriptText: 'مَرْحَبًا بِكَ فِي أَكَادِيمِيَّةِ الأُسْطُورَةِ العَالَمِيَّةِ!',
  },
  {
    key: 'classroom_welcome',
    channel: 'guide',
    expectedPath: 'assets/audio_review/02_classroom_welcome.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'الترحيب بالفصل — أَهْلًا بِكَ فِي فَصْلِكَ، هَيَّ نَبْدَأُ رِحْلَتَنَا',
    scriptText: 'أَهْلًا بِكَ فِي فَصْلِكَ، هَيَّ نَبْدَأُ رِحْلَتَنَا!',
  },
  {
    key: 'readiness_check',
    channel: 'guide',
    expectedPath: 'assets/audio_review/03_readiness_check.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'الاستعداد للتعلم — هَلْ أَنْتَ مُسْتَعِدٌ لِلتَّعَلُّمِ؟ هَيَّ نَبْدَأُ',
    scriptText: 'هَلْ أَنْتَ مُسْتَعِدٌ لِلتَّعَلُّمِ؟ هَيَّ نَبْدَأُ!',
  },
  {
    key: 'english_intro',
    channel: 'guide',
    expectedPath: 'assets/audio_review/04_english_intro.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'مدخل اللغة الإنجليزية — وَالآنَ، حَانَ وَقْتُ اللُّغَةِ الإِنْجِلِيزِيَّةِ',
    scriptText: 'وَالآنَ، حَانَ وَقْتُ اللُّغَةِ الإِنْجِلِيزِيَّةِ!',
    buildingId: 'languages_tower',
  },
  {
    key: 'english_explore',
    channel: 'guide',
    expectedPath: 'assets/audio_review/05_english_explore.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'استكشاف الحروف والقراءة — هَيَّ نَكْتَشِفُ حُرُوفَنَا وَنَتَعَلَّمُ القِرَاءَةَ',
    scriptText: 'هَيَّ نَكْتَشِفُ حُرُوفَنَا وَنَتَعَلَّمُ القِرَاءَةَ!',
    buildingId: 'languages_tower',
  },
  {
    key: 'quran_intro',
    channel: 'guide',
    expectedPath: 'assets/audio_review/06_quran_intro.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'مدخل القرآن الكريم — وَالآنَ، مَوْعِدُنَا مَعَ القُرْآنِ الكَرِيمِ',
    scriptText: 'وَالآنَ، مَوْعِدُنَا مَعَ القُرْآنِ الكَرِيمِ.',
    buildingId: 'dome_of_light',
  },
  {
    key: 'math_intro',
    channel: 'guide',
    expectedPath: 'assets/audio_review/07_math_intro.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'مدخل الرياضيات — هَيَّ نَكْتَشِفُ الأَرْقَامَ وَنَتَعَلَّمُ الرِّيَاضِيَّاتِ',
    scriptText: 'هَيَّ نَكْتَشِفُ الأَرْقَامَ وَنَتَعَلَّمُ الرِّيَاضِيَّاتِ!',
    buildingId: 'numbers_city',
  },
  {
    key: 'activity_success',
    channel: 'guide',
    expectedPath: 'assets/audio_review/08_activity_success.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'التشجيع والنجاح — أَحْسَنْتَ، أَنْتَ بَطَلٌ',
    scriptText: 'أَحْسَنْتَ، أَنْتَ بَطَلٌ!',
  },
  {
    key: 'try_again',
    channel: 'guide',
    expectedPath: 'assets/audio_review/09_try_again.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'المحاولة من جديد — لَا بَأْسَ، حَاوِلْ مَرَّةً أُخْرَى، أَنْتَ تَسْتَطِيعُ',
    scriptText: 'لَا بَأْسَ، حَاوِلْ مَرَّةً أُخْرَى، أَنْتَ تَسْتَطِيعُ.',
  },
  {
    key: 'complete_activity',
    channel: 'guide',
    expectedPath: 'assets/audio_review/12_complete_activity.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'إكمال النشاط — رَائِع، لَقَدْ أَكْمَلْتَ النَّشَاطَ بِنَجَاحٍ',
    scriptText: 'رَائِع، لَقَدْ أَكْمَلْتَ النَّشَاطَ بِنَجَاحٍ!',
  },
  {
    key: 'submit_homework',
    channel: 'guide',
    expectedPath: 'assets/audio_review/13_submit_homework.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'إرسال الواجب — أَحْسَنْتَ، أَرْسِلْ وَاجِبَكَ إِلَى مُعَلِّمَتِكْ',
    scriptText: 'أَحْسَنْتَ، أَرْسِلْ وَاجِبَكَ إِلَى مُعَلِّمَتِكْ.',
  },
  {
    key: 'teacher_approval',
    channel: 'guide',
    expectedPath: 'assets/audio_review/14_teacher_approval.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'اعتماد المعلمة — تَمَّ اعْتِمَادُ إِجَابَتِكَ مِنَ المُعَلِّمَةِ',
    scriptText: 'تَمَّ اعْتِمَادُ إِجَابَتِكَ مِنَ المُعَلِّمَةِ.',
  },
  {
    key: 'complete_lesson',
    channel: 'guide',
    expectedPath: 'assets/audio_review/15_complete_lesson.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'إكمال الدرس — مُبَارَك، لَقَدْ أَكْمَلْتَ دَرْسَكَ',
    scriptText: 'مُبَارَك، لَقَدْ أَكْمَلْتَ دَرْسَكَ!',
  },
  {
    key: 'legend_progress',
    channel: 'guide',
    expectedPath: 'assets/audio_review/16_legend_progress.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'شعار الأسطورة والتشجيع — أَنْتَ تَتَقَدَّمُ كُلَّ يَوْمٍ، وَتَصْنَعُ أُسْطُورَتَكَ',
    scriptText: 'أَنْتَ تَتَقَدَّمُ كُلَّ يَوْمٍ، وَتَصْنَعُ أُسْطُورَتَكَ!',
  },
];

const GUIDE_CATALOG: AudioCatalogEntry[] = [
  ...NEW_VOICE_RECORDINGS_CATALOG,
  {
    key: 'guide_welcome_academy',
    channel: 'guide',
    expectedPath: 'assets/audio_review/01_academy_welcome.mp3',
    format: 'mp3',
    availability: 'available',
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
    expectedPath: 'assets/audio_review/04_english_intro.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تعليمات نشاط برج اللغات (الإنجليزية)',
    scriptText: 'وَالآنَ، حَانَ وَقْتُ اللُّغَةِ الإِنْجِلِيزِيَّةِ!',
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
    expectedPath: 'assets/audio_review/06_quran_intro.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تعليمات نشاط قبة النور (القرآن الكريم)',
    scriptText: 'وَالآنَ، مَوْعِدُنَا مَعَ القُرْآنِ الكَرِيمِ.',
    buildingId: 'dome_of_light',
  },
  {
    key: 'guide_instr_math',
    channel: 'guide',
    expectedPath: 'assets/audio_review/07_math_intro.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تعليمات نشاط مدينة الأرقام (الحساب)',
    scriptText: 'هَيَّ نَكْتَشِفُ الأَرْقَامَ وَنَتَعَلَّمُ الرِّيَاضِيَّاتِ!',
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
    expectedPath: 'assets/audio_review/08_activity_success.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تشجيع الإجابة الصحيحة',
    scriptText: 'أَحْسَنْتَ، أَنْتَ بَطَلٌ!',
  },
  {
    key: 'guide_encourage_try_again',
    channel: 'guide',
    expectedPath: 'assets/audio_review/09_try_again.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تشجيع المحاولة مجددًا',
    scriptText: 'لَا بَأْسَ، حَاوِلْ مَرَّةً أُخْرَى، أَنْتَ تَسْتَطِيعُ.',
  },
  {
    key: 'guide_encourage_count_carefully',
    channel: 'guide',
    expectedPath: 'assets/audio_review/09_try_again.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'تشجيع العدّ بعناية في الحساب',
    scriptText: 'لَا بَأْسَ، حَاوِلْ مَرَّةً أُخْرَى، أَنْتَ تَسْتَطِيعُ.',
    buildingId: 'numbers_city',
  },
  {
    key: 'guide_done_noor_sent',
    channel: 'guide',
    expectedPath: 'assets/audio_review/13_submit_homework.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'رسالة إرسال واجب نور البيان للمعلمة',
    scriptText: 'أَحْسَنْتَ، أَرْسِلْ وَاجِبَكَ إِلَى مُعَلِّمَتِكْ.',
    buildingId: 'reading_house',
  },
  {
    key: 'guide_done_quran_sent',
    channel: 'guide',
    expectedPath: 'assets/audio_review/13_submit_homework.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'رسالة إرسال تسميع القرآن للمعلمة',
    scriptText: 'أَحْسَنْتَ، أَرْسِلْ وَاجِبَكَ إِلَى مُعَلِّمَتِكْ.',
    buildingId: 'dome_of_light',
  },
  {
    key: 'guide_done_task_approved',
    channel: 'guide',
    expectedPath: 'assets/audio_review/14_teacher_approval.mp3',
    format: 'mp3',
    availability: 'available',
    runtimeFallback: 'speech_synthesis_ar',
    label: 'رسالة إتمام واجب اليوم',
    scriptText: 'تَمَّ اعْتِمَادُ إِجَابَتِكَ مِنَ المُعَلِّمَةِ.',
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
