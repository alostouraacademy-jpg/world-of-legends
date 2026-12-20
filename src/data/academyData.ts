import {
  AvatarConfig,
  BuildingId,
  BuildingInfo,
  ClassroomEnglishDayLesson,
  ClassroomId,
  ClassroomInfo,
  DailyTasksMap,
  DayCurriculum,
  EnglishClassroomCurriculum,
  StaffAccount,
  StudentRecord,
  SubjectId,
} from '../types/academy';
import type {
  ClassroomMathDayLesson,
  MathClassroomCurriculum,
} from '../types/academy';
import {
  CUSTOM_ENGLISH_CURRICULA,
  HONEY_KG1_ENGLISH_CURRICULUM,
  buildLegacyClassroomEnglishCurriculum,
  createClassroomEnglishCurriculum,
} from './englishCurriculum';
import {
  HONEY_KG1_MATH_CURRICULUM,
  OCEAN_KG2_MATH_CURRICULUM,
  getMathCurriculumForClassroom as resolveMathCurriculum,
  getMathDayLesson as resolveMathDayLesson,
  registerLegacyMathDaysProvider,
} from './mathCurriculum';

export const ACADEMY_TAGLINE = 'نتعلم، نكتشف، ننجز... ونصنع أسطورتنا!';

export const CLASSROOMS: Record<ClassroomId, ClassroomInfo> = {
  honey: {
    id: 'honey',
    name: 'فصل العسل',
    grade: 'KG1',
    count: 30,
    districtName: 'حي العسل',
    primaryColor: '#F59E0B',
    accentColor: '#FDE047',
    description: 'خلايا النحل الذهبية ونهر العسل والأزهار والفراشات',
    spawnPos: [22, -22],
  },
  ocean: {
    id: 'ocean',
    name: 'فصل المحيط',
    grade: 'KG2',
    count: 30,
    districtName: 'حي المحيط',
    primaryColor: '#0EA5E9',
    accentColor: '#2DD4BF',
    description: 'المنازل البحرية والمرجان والأسماك والسلاحف والغواصة',
    spawnPos: [-22, -22],
  },
  fun: {
    id: 'fun',
    name: 'فصل مملكة المرح',
    grade: 'KG3',
    count: 29,
    districtName: 'مملكة المرح',
    primaryColor: '#A855F7',
    accentColor: '#EC4899',
    description: 'القلعة الملونة وساحات الألعاب والنوافير الملكية',
    spawnPos: [-22, 22],
  },
  train: {
    id: 'train',
    name: 'فصل القطار',
    grade: 'KG3',
    count: 33,
    districtName: 'حي القطار',
    primaryColor: '#F97316',
    accentColor: '#2563EB',
    description: 'محطة القطار والسكك الحديدية والجسور والقطار المتحرك',
    spawnPos: [22, 22],
  },
};

export const CLASSROOM_LIST: ClassroomInfo[] = [
  CLASSROOMS.honey,
  CLASSROOMS.ocean,
  CLASSROOMS.fun,
  CLASSROOMS.train,
];

export const SUBJECTS: Record<
  SubjectId,
  { id: SubjectId; name: string; buildingId: BuildingId; autoApprove: boolean; color: string }
> = {
  english: {
    id: 'english',
    name: 'الإنجليزية',
    buildingId: 'languages_tower',
    autoApprove: true,
    color: '#2563EB',
  },
  noor: {
    id: 'noor',
    name: 'نور البيان',
    buildingId: 'reading_house',
    autoApprove: false,
    color: '#D97706',
  },
  quran: {
    id: 'quran',
    name: 'القرآن الكريم',
    buildingId: 'dome_of_light',
    autoApprove: false,
    color: '#0D9488',
  },
  math: {
    id: 'math',
    name: 'الحساب',
    buildingId: 'numbers_city',
    autoApprove: true,
    color: '#7C3AED',
  },
  spelling: {
    id: 'spelling',
    name: 'التهجي',
    buildingId: 'reading_house',
    autoApprove: false,
    color: '#EC4899',
  },
};

export const SUBJECT_LIST = [
  SUBJECTS.english,
  SUBJECTS.noor,
  SUBJECTS.quran,
  SUBJECTS.math,
  SUBJECTS.spelling,
];

export const BUILDINGS: Record<BuildingId, BuildingInfo> = {
  castle: {
    id: 'castle',
    name: 'قلعة أكاديمية الأسطورة',
    subtitle: 'المركز الرئيسي',
    position: [0, 0],
    portalRadius: 7.5,
    color: '#D97706',
    description: 'مركز المغامرة، خطة الأيام العشرة، وتخصيص شخصية البطل',
  },
  languages_tower: {
    id: 'languages_tower',
    name: 'برج اللغات',
    subtitle: 'الحروف والكلمات والمحادثة الإنجليزية',
    subjectId: 'english',
    position: [-26, -10],
    portalRadius: 6,
    color: '#2563EB',
    description: 'تعلم الحروف والكلمات الإنجليزية بالصوت واللعب',
  },
  reading_house: {
    id: 'reading_house',
    name: 'بيت القراءة',
    subtitle: 'نور البيان والقراءة العربية',
    subjectId: 'noor',
    position: [26, -10],
    portalRadius: 6,
    color: '#EA580C',
    description: 'تعلّم الحروف بالحركات وتهجئة الكلمات وإرسال الإنجاز للمعلمة',
  },
  dome_of_light: {
    id: 'dome_of_light',
    name: 'قبة النور',
    subtitle: 'القرآن الكريم وتلاوة المنشاوي',
    subjectId: 'quran',
    position: [0, -34],
    portalRadius: 6.5,
    color: '#0D9488',
    description: 'استمع لتلاوة الشيخ المنشاوي الهادئة وسجّل تسميعك اليومي',
  },
  numbers_city: {
    id: 'numbers_city',
    name: 'مدينة الأرقام',
    subtitle: 'الحساب العربي والإنجليزي',
    subjectId: 'math',
    position: [-26, 18],
    portalRadius: 6,
    color: '#7C3AED',
    description: 'ألغاز العدّ والجمع بالأرقام العربية والإنجليزية',
  },
  heroes_arena: {
    id: 'heroes_arena',
    name: 'ساحة الأبطال',
    subtitle: 'النجوم والأوسمة والشهادات',
    position: [26, 18],
    portalRadius: 6,
    color: '#DB2777',
    description: 'منصة الأوسمة ولوحة نجوم الأكاديمية وشهادة الإنجاز',
  },
};

export const BUILDING_LIST: BuildingInfo[] = Object.values(BUILDINGS);

export const STAFF_ACCOUNTS: StaffAccount[] = [
  {
    id: 'teacher_bushra',
    name: 'أ. بشرى الخلاقي',
    title: 'معلمة اللغة الإنجليزية (العسل والمحيط)',
    role: 'teacher',
    pin: '1111',
    subjects: ['english'],
    classrooms: ['honey', 'ocean'],
  },
  {
    id: 'teacher_sara_k',
    name: 'أ. سارة الخلاقي',
    title: 'معلمة اللغة الإنجليزية (القطار ومملكة المرح)',
    role: 'teacher',
    pin: '1111',
    subjects: ['english'],
    classrooms: ['train', 'fun'],
  },
  {
    id: 'teacher_yasmin',
    name: 'أ. ياسمين بادبيان',
    title: 'معلمة نور البيان والتهجي (القطار والعسل)',
    role: 'teacher',
    pin: '1111',
    subjects: ['noor', 'spelling'],
    classrooms: ['train', 'honey'],
  },
  {
    id: 'teacher_majida',
    name: 'أ. مجيدة باجمعان',
    title: 'معلمة نور البيان والتهجي (مملكة المرح والمحيط)',
    role: 'teacher',
    pin: '1111',
    subjects: ['noor', 'spelling'],
    classrooms: ['fun', 'ocean'],
  },
  {
    id: 'teacher_sara_h',
    name: 'أ. سارة الحامد',
    title: 'معلمة القرآن الكريم (الفصول الأربعة)',
    role: 'teacher',
    pin: '1111',
    subjects: ['quran'],
    classrooms: ['honey', 'ocean', 'fun', 'train'],
  },
  {
    id: 'supervisor_ruqayyah',
    name: 'أ. رقية أحمد',
    title: 'المشرفة العامة — صلاحيات كاملة',
    role: 'supervisor',
    pin: '9999',
    subjects: ['english', 'noor', 'quran', 'math', 'spelling'],
    classrooms: ['honey', 'ocean', 'fun', 'train'],
  },
];

export const TEN_DAY_CURRICULUM: DayCurriculum[] = [
  {
    day: 1,
    themeTitle: 'انطلاقة المستكشف الصغير',
    english: {
      letter: 'A',
      word: 'Apple',
      arabicMeaning: 'تفاحة',
      emoji: '🍎',
      options: [
        { letter: 'A', word: 'Apple' },
        { letter: 'B', word: 'Ball' },
        { letter: 'C', word: 'Cat' },
      ],
    },
    noor: {
      lessonTitle: 'حرف الألف والباء بالفتحة',
      focusChars: ['أَ', 'بَ', 'تَ'],
      sampleWord: 'أَ بَ تَ',
      syllables: ['أَ', 'بَ', 'تَ'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٥',
      verses: [
        'آمَنَ الرَّسُولُ بِمَا أُنزِلَ إِلَيْهِ مِن رَّبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِّن رُّسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ',
      ],
      audioSlotKey: 'minshawi_baqarah_285',
    },
    math: {
      title: 'التعرف على الأرقام والعد (العدد ٢)',
      targetArabic: '٢',
      targetNumber: 2,
      question: 'كم نجمة لامعة تظهر في الصندوق؟',
      visualCountA: 2,
      visualCountB: 0,
      options: [1, 2, 3],
    },
  },
  {
    day: 2,
    themeTitle: 'أصدقاء الحي الذهبي',
    english: {
      letter: 'B',
      word: 'Bee',
      arabicMeaning: 'نحلة',
      emoji: '🐝',
      options: [
        { letter: 'B', word: 'Bee' },
        { letter: 'A', word: 'Apple' },
        { letter: 'D', word: 'Duck' },
      ],
    },
    noor: {
      lessonTitle: 'حرف الثاء والجيم بالفتحة',
      focusChars: ['ثَ', 'جَ', 'حَ'],
      sampleWord: 'حَ جَ بَ',
      syllables: ['حَ', 'جَ', 'بَ'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٥',
      verses: [
        'آمَنَ الرَّسُولُ بِمَا أُنزِلَ إِلَيْهِ مِن رَّبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِّن رُّسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ',
      ],
      audioSlotKey: 'minshawi_baqarah_285',
    },
    math: {
      title: 'العد البصري حتى ٥ (العدد ٤)',
      targetArabic: '٤',
      targetNumber: 4,
      question: 'عدّ النجوم الذهبية، كم نجمة لدينا؟',
      visualCountA: 4,
      visualCountB: 0,
      options: [3, 4, 5],
    },
  },
  {
    day: 3,
    themeTitle: 'أسرار البحار واللؤلؤ',
    english: {
      letter: 'C',
      word: 'Cat',
      arabicMeaning: 'قطة',
      emoji: '🐱',
      options: [
        { letter: 'C', word: 'Cat' },
        { letter: 'E', word: 'Elephant' },
        { letter: 'B', word: 'Bee' },
      ],
    },
    noor: {
      lessonTitle: 'حروف الخاء والدال والذال',
      focusChars: ['خَ', 'دَ', 'ذَ'],
      sampleWord: 'دَ خَ لَ',
      syllables: ['دَ', 'خَ', 'لَ'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٥',
      verses: [
        'آمَنَ الرَّسُولُ بِمَا أُنزِلَ إِلَيْهِ مِن رَّبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِّن رُّسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ',
      ],
      audioSlotKey: 'minshawi_baqarah_285',
    },
    math: {
      title: 'الجمع البسيط حتى ٣ (١ + ٢)',
      targetArabic: '٣',
      targetNumber: 3,
      question: 'كم نجمة لدينا إذا جمعنا ١ + ٢ ؟',
      visualCountA: 1,
      visualCountB: 2,
      options: [2, 3, 4],
    },
  },
  {
    day: 4,
    themeTitle: 'رحلة القطار السريع',
    english: {
      letter: 'D',
      word: 'Duck',
      arabicMeaning: 'بطة',
      emoji: '🦆',
      options: [
        { letter: 'D', word: 'Duck' },
        { letter: 'C', word: 'Cat' },
        { letter: 'F', word: 'Fish' },
      ],
    },
    noor: {
      lessonTitle: 'حروف الراء والزاي والسين',
      focusChars: ['رَ', 'زَ', 'سَ'],
      sampleWord: 'سَ رَ حَ',
      syllables: ['سَ', 'رَ', 'حَ'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٥',
      verses: [
        'آمَنَ الرَّسُولُ بِمَا أُنزِلَ إِلَيْهِ مِن رَّبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِّن رُّسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ',
      ],
      audioSlotKey: 'minshawi_baqarah_285',
    },
    math: {
      title: 'الجمع البسيط حتى ٤ (٢ + ٢)',
      targetArabic: '٤',
      targetNumber: 4,
      question: 'كم نجمة لدينا إذا جمعنا ٢ + ٢ ؟',
      visualCountA: 2,
      visualCountB: 2,
      options: [3, 4, 5],
    },
  },
  {
    day: 5,
    themeTitle: 'مهرجان مملكة المرح',
    english: {
      letter: 'E',
      word: 'Elephant',
      arabicMeaning: 'فيل',
      emoji: '🐘',
      options: [
        { letter: 'E', word: 'Elephant' },
        { letter: 'A', word: 'Apple' },
        { letter: 'G', word: 'Goat' },
      ],
    },
    noor: {
      lessonTitle: 'حروف الشين والصاد والضاد',
      focusChars: ['شَ', 'صَ', 'ضَ'],
      sampleWord: 'صَ دَ قَ',
      syllables: ['صَ', 'دَ', 'قَ'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٥',
      verses: [
        'آمَنَ الرَّسُولُ بِمَا أُنزِلَ إِلَيْهِ مِن رَّبِّهِ وَالْمُؤْمِنُونَ ۚ كُلٌّ آمَنَ بِاللَّهِ وَمَلَائِكَتِهِ وَكُتُبِهِ وَرُسُلِهِ لَا نُفَرِّقُ بَيْنَ أَحَدٍ مِّن رُّسُلِهِ ۚ وَقَالُوا سَمِعْنَا وَأَطَعْنَا ۖ غُفْرَانَكَ رَبَّنَا وَإِلَيْكَ الْمَصِيرُ',
      ],
      audioSlotKey: 'minshawi_baqarah_285',
    },
    math: {
      title: 'اختيار العدد الأصغر',
      targetArabic: '١',
      targetNumber: 1,
      question: 'أيهما أقل؟ اختر العدد الأصغر بين ٤ و ١',
      visualCountA: 4,
      visualCountB: 1,
      options: [1, 3, 4],
    },
  },
  {
    day: 6,
    themeTitle: 'حديقة الحروف والزهور',
    english: {
      letter: 'F',
      word: 'Fish',
      arabicMeaning: 'سمكة',
      emoji: '🐟',
      options: [
        { letter: 'F', word: 'Fish' },
        { letter: 'D', word: 'Duck' },
        { letter: 'H', word: 'Horse' },
      ],
    },
    noor: {
      lessonTitle: 'حركة الكسرة الجميلة',
      focusChars: ['بِ', 'تِ', 'سِ'],
      sampleWord: 'شَ رِ بَ',
      syllables: ['شَ', 'رِ', 'بَ'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٦',
      verses: [
        'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنتَ مَوْلَانَا فَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ',
      ],
      audioSlotKey: 'minshawi_baqarah_286',
    },
    math: {
      title: 'اختيار العدد الأكبر',
      targetArabic: '٥',
      targetNumber: 5,
      question: 'أيهما أكثر؟ اختر العدد الأكبر بين ٢ و ٥',
      visualCountA: 2,
      visualCountB: 5,
      options: [2, 3, 5],
    },
  },
  {
    day: 7,
    themeTitle: 'مغامرة الأبراج المضيئة',
    english: {
      letter: 'G',
      word: 'Giraffe',
      arabicMeaning: 'زرافة',
      emoji: '🦒',
      options: [
        { letter: 'G', word: 'Giraffe' },
        { letter: 'E', word: 'Elephant' },
        { letter: 'I', word: 'Ice' },
      ],
    },
    noor: {
      lessonTitle: 'حركة الضمة المشرقة',
      focusChars: ['كُ', 'تُ', 'بُ'],
      sampleWord: 'كُ تِ بَ',
      syllables: ['كُ', 'تِ', 'بَ'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٦',
      verses: [
        'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنتَ مَوْلَانَا فَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ',
      ],
      audioSlotKey: 'minshawi_baqarah_286',
    },
    math: {
      title: 'المقارنة بين عددين (أصغر من <)',
      targetArabic: 'أصغر من (<)',
      targetNumber: 2,
      question: 'قارن بين المجموعتين: ضع الرمز المناسب بين ٢ و ٤ ( ٢ [ ؟ ] ٤ )',
      visualCountA: 2,
      visualCountB: 4,
      options: [1, 2, 3],
    },
  },
  {
    day: 8,
    themeTitle: 'جسور الصداقة والتعاون',
    english: {
      letter: 'H',
      word: 'House',
      arabicMeaning: 'بيت',
      emoji: '🏠',
      options: [
        { letter: 'H', word: 'House' },
        { letter: 'F', word: 'Fish' },
        { letter: 'J', word: 'Juice' },
      ],
    },
    noor: {
      lessonTitle: 'المد بالألف',
      focusChars: ['بَا', 'تَا', 'سَا'],
      sampleWord: 'قَا لَ',
      syllables: ['قَا', 'لَ'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٦',
      verses: [
        'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنتَ مَوْلَانَا فَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ',
      ],
      audioSlotKey: 'minshawi_baqarah_286',
    },
    math: {
      title: 'المقارنة بين عددين (أكبر من >)',
      targetArabic: 'أكبر من (>)',
      targetNumber: 1,
      question: 'قارن بين المجموعتين: ضع الرمز المناسب بين ٤ و ١ ( ٤ [ ؟ ] ١ )',
      visualCountA: 4,
      visualCountB: 1,
      options: [1, 2, 3],
    },
  },
  {
    day: 9,
    themeTitle: 'سفينة الإبداع والنجوم',
    english: {
      letter: 'I',
      word: 'Igloo',
      arabicMeaning: 'كوخ ثلجي',
      emoji: '🏔️',
      options: [
        { letter: 'I', word: 'Igloo' },
        { letter: 'H', word: 'House' },
        { letter: 'G', word: 'Giraffe' },
      ],
    },
    noor: {
      lessonTitle: 'المد بالواو والياء',
      focusChars: ['نُو', 'فِي', 'قِي'],
      sampleWord: 'نُو رِي',
      syllables: ['نُو', 'رِي'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٦',
      verses: [
        'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنتَ مَوْلَانَا فَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ',
      ],
      audioSlotKey: 'minshawi_baqarah_286',
    },
    math: {
      title: 'المقارنة بين عددين (يساوي =)',
      targetArabic: 'يساوي (=)',
      targetNumber: 3,
      question: 'قارن بين المجموعتين: ضع الرمز المناسب بين ٣ و ٣ ( ٣ [ ؟ ] ٣ )',
      visualCountA: 3,
      visualCountB: 3,
      options: [1, 2, 3],
    },
  },
  {
    day: 10,
    themeTitle: 'التتويج وصناعة الأسطورة',
    english: {
      letter: 'J',
      word: 'Joy',
      arabicMeaning: 'فرح',
      emoji: '🌟',
      options: [
        { letter: 'J', word: 'Joy' },
        { letter: 'A', word: 'Apple' },
        { letter: 'I', word: 'Igloo' },
      ],
    },
    noor: {
      lessonTitle: 'قراءة جملة كاملة',
      focusChars: ['قَ', 'رَ', 'أَ'],
      sampleWord: 'قَرَأَ كِتَابًا',
      syllables: ['قَـ', 'رَ', 'أَ'],
    },
    quran: {
      surahId: '2',
      surahName: 'سورة البقرة',
      ayahRange: 'الآية ٢٨٦',
      verses: [
        'لَا يُكَلِّفُ اللَّهُ نَفْسًا إِلَّا وُسْعَهَا ۚ لَهَا مَا كَسَبَتْ وَعَلَيْهَا مَا اكْتَسَبَتْ ۗ رَبَّنَا لَا تُؤَاخِذْنَا إِن نَّسِينَا أَوْ أَخْطَأْنَا ۚ رَبَّنَا وَلَا تَحْمِلْ عَلَيْنَا إِصْرًا كَمَا حَمَلْتَهُ عَلَى الَّذِينَ مِن قَبْلِنَا ۚ رَبَّنَا وَلَا تُحَمِّلْنَا مَا لَا طَاقَةَ لَنَا بِهِ ۖ وَاعْفُ عَنَّا وَاغْفِرْ لَنَا وَارْحَمْنَا ۚ أَنتَ مَوْلَانَا فَانصُرْنَا عَلَى الْقَوْمِ الْكَافِرِينَ',
      ],
      audioSlotKey: 'minshawi_baqarah_286',
    },
    math: {
      title: 'تحدي الجمع المتنوع حتى ٥ (٤ + ١)',
      targetArabic: '٥',
      targetNumber: 5,
      question: 'تحدي أبطال مدينة الأرقام: كم نجمة لدينا إذا جمعنا ٤ + ١ ؟',
      visualCountA: 4,
      visualCountB: 1,
      options: [3, 4, 5],
    },
  },
];

// Synthetic Arabic student names — strictly fictional demo roster (total 122: 30 + 30 + 29 + 33)
const BOY_FIRST_NAMES = [
  'أحمد', 'عمر', 'يوسف', 'محمد', 'علي', 'زياد', 'كريم', 'سالم', 'خالد', 'إبراهيم',
  'أنس', 'طارق', 'مازن', 'راشد', 'سعود', 'بدر', 'سلطان', 'حمزة', 'بلال', 'تيم',
  'رامي', 'هيثم', 'لؤي', 'فارس', 'معاذ', 'مؤيد', 'يزن', 'غيث', 'ريان', 'نواف',
];

const GIRL_FIRST_NAMES = [
  'لينا', 'سارة', 'مريم', 'جنى', 'نور', 'تالا', 'ليان', 'جوري', 'ريم', 'فاطمة',
  'عائشة', 'حلا', 'دانا', 'رهف', 'ملك', 'حور', 'زينب', 'آمنة', 'أروى', 'شهد',
  'غلا', 'رغد', 'سديم', 'وتين', 'ميرا', 'ياسمين', 'هيا', 'نجود', 'تولين', 'أسيل',
];

const FAMILY_NAMES = [
  'السالم', 'العلي', 'المبارك', 'الرشيد', 'المنصور', 'الفهد', 'الحربي', 'القحطاني',
  'العتيبي', 'الشمري', 'الزهراني', 'الغامدي', 'الأنصاري', 'النجار', 'العمري', 'الشريف',
];

const OUTFIT_PALETTE = ['#2563EB', '#EC4899', '#F59E0B', '#10B981', '#8B5CF6', '#EF4444'];
const HAIR_PALETTE = ['#27272A', '#5C4033', '#78350F', '#18181B'];
const BACKPACK_PALETTE = ['#F97316', '#0EA5E9', '#A855F7', '#FACC15', '#14B8A6'];

function buildInitialDays(seedOffset: number): Record<number, DailyTasksMap> {
  const days: Record<number, DailyTasksMap> = {};
  for (let d = 1; d <= 10; d++) {
    // Seed day 1 & 2 with realistic demo statuses for a few sample students so Teacher/Supervisor dashboards have rich initial data
    const isSeedSample = d === 1 && seedOffset < 8;
    days[d] = {
      english: {
        status: isSeedSample && seedOffset % 2 === 0 ? 'auto_approved' : 'not_started',
        score: isSeedSample && seedOffset % 2 === 0 ? 100 : undefined,
      },
      noor: {
        status: isSeedSample && seedOffset % 3 === 0
          ? 'teacher_approved'
          : isSeedSample && seedOffset % 3 === 1
          ? 'pending_review'
          : 'not_started',
      },
      quran: {
        status: isSeedSample && seedOffset % 2 === 1
          ? 'pending_review'
          : isSeedSample && seedOffset % 4 === 0
          ? 'teacher_approved'
          : 'not_started',
      },
      math: {
        status: isSeedSample && seedOffset % 3 === 0 ? 'auto_approved' : 'not_started',
      },
      spelling: {
        status: 'not_started',
      },
    };
  }
  return days;
}

export function generateInitialStudents(): StudentRecord[] {
  const roster: StudentRecord[] = [];
  const specs: { classroomId: ClassroomId; count: number; idPrefix: number }[] = [
    { classroomId: 'honey', count: 30, idPrefix: 1000 },
    { classroomId: 'ocean', count: 30, idPrefix: 2000 },
    { classroomId: 'fun', count: 29, idPrefix: 3000 },
    { classroomId: 'train', count: 33, idPrefix: 4000 },
  ];

  let globalIndex = 0;

  for (const spec of specs) {
    for (let i = 1; i <= spec.count; i++) {
      const isGirl = (i + globalIndex) % 2 === 0;
      const firstName = isGirl
        ? GIRL_FIRST_NAMES[(i + globalIndex) % GIRL_FIRST_NAMES.length]
        : BOY_FIRST_NAMES[(i + globalIndex) % BOY_FIRST_NAMES.length];
      const familyName = FAMILY_NAMES[(i * 3 + globalIndex) % FAMILY_NAMES.length];

      const avatar: AvatarConfig = {
        gender: isGirl ? 'girl' : 'boy',
        outfitColor: OUTFIT_PALETTE[(i + globalIndex) % OUTFIT_PALETTE.length],
        hairColor: HAIR_PALETTE[(i + globalIndex) % HAIR_PALETTE.length],
        headwearColor: isGirl ? '#F472B6' : '#F59E0B',
        backpackColor: BACKPACK_PALETTE[(i + globalIndex) % BACKPACK_PALETTE.length],
      };

      const days = buildInitialDays(i - 1);
      const completedCount = Object.values(days[1]).filter(
        (t) => t.status === 'auto_approved' || t.status === 'teacher_approved'
      ).length;

      roster.push({
        id: String(spec.idPrefix + i),
        pin: '1234',
        name: `${firstName} ${familyName}`,
        classroomId: spec.classroomId,
        avatar,
        stars: 3 + completedCount * 2,
        badges: completedCount > 0 ? ['وسام البداية المشرقة'] : [],
        currentDay: 1,
        days,
      });

      globalIndex++;
    }
  }

  return roster;
}

export function getStaffForAssignment(
  classroomId: ClassroomId,
  subjectId: SubjectId
): StaffAccount | undefined {
  return STAFF_ACCOUNTS.find(
    (s) =>
      s.role === 'teacher' &&
      s.classrooms.includes(classroomId) &&
      s.subjects.includes(subjectId)
  );
}

export function getStatusLabel(status: string): string {
  switch (status) {
    case 'not_started':
      return 'لم يبدأ';
    case 'pending_review':
      return 'بانتظار المعلمة';
    case 'needs_practice':
      return 'يحتاج تدريبًا (تمت مراجعة المعلمة)';
    case 're_record_requested':
      return 'مطلوب إعادة التسجيل من المعلمة';
    case 'auto_approved':
      return 'معتمد (تلقائيًا)';
    case 'teacher_approved':
      return 'معتمد (من المعلمة)';
    default:
      return status;
  }
}

export function formatArabicNoteDateTime(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(d);
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

export function getTeacherNoteAuthorLabel(
  task: {
    noteUpdatedBy?: string;
    reviewedBy?: string;
  } | undefined,
  classroomId: ClassroomId,
  subjectId: SubjectId
): string {
  if (task?.noteUpdatedBy && task.noteUpdatedBy.trim()) {
    return task.noteUpdatedBy.trim();
  }
  if (task?.reviewedBy && task.reviewedBy.trim()) {
    return task.reviewedBy.trim();
  }
  return getStaffForAssignment(classroomId, subjectId)?.name ?? 'المعلمة';
}

export function toArabicDigits(input: number | string): string {
  const map = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(input).replace(/\d/g, (d) => map[Number(d)]);
}

const LEGACY_ENGLISH_CURRICULA_CACHE: Partial<
  Record<ClassroomId, EnglishClassroomCurriculum>
> = {};

/**
 * Selects the English curriculum by classroomId:
 * - 'honey' (KG1) -> independent 7-letter (A-G) + 3-review curriculum
 * - 'ocean' (KG2), 'fun' (KG3), 'train' (KG3) -> preserved legacy curriculum
 *   (or future registered custom curricula via CUSTOM_ENGLISH_CURRICULA)
 */
export function getEnglishCurriculumForClassroom(
  classroomId: ClassroomId
): EnglishClassroomCurriculum {
  const custom = CUSTOM_ENGLISH_CURRICULA[classroomId];
  if (custom) {
    return custom;
  }

  const cached = LEGACY_ENGLISH_CURRICULA_CACHE[classroomId];
  if (cached) {
    return cached;
  }

  const grade = CLASSROOMS[classroomId]?.grade ?? 'KG1';
  const built = buildLegacyClassroomEnglishCurriculum(
    classroomId,
    grade,
    TEN_DAY_CURRICULUM
  );
  LEGACY_ENGLISH_CURRICULA_CACHE[classroomId] = built;
  return built;
}

export function getEnglishDayLesson(
  classroomId: ClassroomId,
  day: number
): ClassroomEnglishDayLesson {
  const curriculum = getEnglishCurriculumForClassroom(classroomId);
  const clampedDay = Math.max(1, Math.min(curriculum.totalDays, Math.round(day || 1)));
  return curriculum.days[clampedDay] ?? curriculum.days[1];
}

export { HONEY_KG1_ENGLISH_CURRICULUM, createClassroomEnglishCurriculum };

registerLegacyMathDaysProvider(() => TEN_DAY_CURRICULUM);

/**
 * Selects the Math curriculum by classroomId:
 * - 'honey' (KG1) & 'ocean' (KG2) -> identical unified young learners math curriculum (Days 1-5 numbers 1..5, Days 6-10 all 4 skills)
 * - 'fun' (KG3) & 'train' (KG3) -> preserved legacy TEN_DAY_CURRICULUM.math
 */
export function getMathCurriculumForClassroom(
  classroomId: ClassroomId
): MathClassroomCurriculum {
  return resolveMathCurriculum(classroomId, TEN_DAY_CURRICULUM);
}

export function getMathDayLesson(
  classroomId: ClassroomId,
  day: number
): ClassroomMathDayLesson {
  return resolveMathDayLesson(classroomId, day, TEN_DAY_CURRICULUM);
}

export { HONEY_KG1_MATH_CURRICULUM, OCEAN_KG2_MATH_CURRICULUM };

