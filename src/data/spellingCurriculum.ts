import type {
  ClassroomId,
  SpellingClassroomCurriculum,
  SpellingDayLesson,
} from '../types/academy';

export type { SpellingClassroomCurriculum, SpellingDayLesson };

interface UnifiedSpellingDayBase {
  day: number;
  titleAr: string;
  subtitleAr: string;
  googleDriveVideoUrl: string; // رابط فيديو Google Drive (فارغ حالياً لحين إدخال الروابط الصحيحة)
  focusLetters: readonly string[];
  sampleWords: readonly string[];
}

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;

function toArabicDayNumeral(n: number): string {
  return String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

export type SpellingDayMode =
  | 'watch_only'
  | 'video_and_record'
  | 'phrase_and_record';

export const SPELLING_DAY5_BASMALAH_AR = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
export const SPELLING_DAY10_ALHAMDULILLAH_AR = 'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ';

export interface SpellingDayPlan {
  day: number;
  mode: SpellingDayMode;
  requiresVideo: boolean;
  requiresRecording: boolean;
  phraseAr: string;
  phraseLabelAr: string;
}

export function getSpellingDayPlan(day: number): SpellingDayPlan {
  if (day >= 1 && day <= 4) {
    return {
      day,
      mode: 'watch_only',
      requiresVideo: true,
      requiresRecording: false,
      phraseAr: '',
      phraseLabelAr: '',
    };
  }
  if (day === 5) {
    return {
      day: 5,
      mode: 'video_and_record',
      requiresVideo: true,
      requiresRecording: true,
      phraseAr: SPELLING_DAY5_BASMALAH_AR,
      phraseLabelAr: 'اقرأ العبارة بالرسم العثماني وسجّل صوتك',
    };
  }
  if (day >= 6 && day <= 9) {
    return {
      day,
      mode: 'watch_only',
      requiresVideo: true,
      requiresRecording: false,
      phraseAr: '',
      phraseLabelAr: '',
    };
  }
  if (day === 10) {
    return {
      day: 10,
      mode: 'phrase_and_record',
      requiresVideo: false,
      requiresRecording: true,
      phraseAr: SPELLING_DAY10_ALHAMDULILLAH_AR,
      phraseLabelAr: 'اقرأ العبارة بالرسم العثماني وسجّل صوتك',
    };
  }
  return {
    day,
    mode: 'watch_only',
    requiresVideo: false,
    requiresRecording: false,
    phraseAr: '',
    phraseLabelAr: '',
  };
}

export function isSpellingWatchOnlyDay(day: number): boolean {
  return getSpellingDayPlan(day).mode === 'watch_only';
}

export function requiresSpellingRecording(day: number): boolean {
  return getSpellingDayPlan(day).requiresRecording;
}

export function requiresSpellingVideo(day: number): boolean {
  return getSpellingDayPlan(day).requiresVideo;
}

/**
 * مصدر المنهج الموحد للتهجي (١٠ أيام) لجميع الفصول الأربعة دون تكرار أو اختلاق نصوص.
 * تستخدم الفصول الأربعة الفيديوهات والترتيب نفسه مع اختلاف الهوية البصرية في الواجهة فقط.
 */
export const UNIFIED_SPELLING_DAYS: readonly UnifiedSpellingDayBase[] = Array.from(
  { length: 10 },
  (_, index) => {
    const day = index + 1;
    const dayAr = toArabicDayNumeral(day);
    const plan = getSpellingDayPlan(day);
    const titleAr =
      day === 5
        ? `درس التهجي — اليوم ${dayAr} (البسملة والتسجيل)`
        : day === 10
        ? `درس التهجي — اليوم ${dayAr} (الحمد لله والتسجيل)`
        : day >= 6 && day <= 9
        ? `درس التهجي — اليوم ${dayAr} (مشاهدة فيديو الحمد لله)`
        : `درس التهجي — اليوم ${dayAr} (مشاهدة فقط)`;
    const subtitleAr =
      plan.mode === 'watch_only'
        ? `شاهد فيديو درس التهجي لليوم ${dayAr} ثم اضغط «تم إكمال المشاهدة»`
        : plan.mode === 'video_and_record'
        ? `شاهد الفيديو أولًا ثم اقرأ البسملة بالرسم العثماني وسجّل صوتك للمعلمة`
        : `اقرأ العبارة بالرسم العثماني وسجّل صوتك للمعلمة`;
    return {
      day,
      titleAr,
      subtitleAr,
      googleDriveVideoUrl: '',
      focusLetters: [],
      sampleWords: [],
    };
  }
);

function buildUnifiedCurriculumForClassroom(
  classroomId: ClassroomId,
  grade: string
): SpellingClassroomCurriculum {
  return {
    classroomId,
    grade,
    curriculumVersion: '3.0.0-unified',
    days: UNIFIED_SPELLING_DAYS.map((base) => ({
      ...base,
      classroomId,
    })),
  };
}

export const HONEY_KG1_SPELLING_CURRICULUM: SpellingClassroomCurriculum =
  buildUnifiedCurriculumForClassroom('honey', 'KG1');

export const OCEAN_KG2_SPELLING_CURRICULUM: SpellingClassroomCurriculum =
  buildUnifiedCurriculumForClassroom('ocean', 'KG2');

export const FUN_KG3_SPELLING_CURRICULUM: SpellingClassroomCurriculum =
  buildUnifiedCurriculumForClassroom('fun', 'KG3');

export const TRAIN_KG3_SPELLING_CURRICULUM: SpellingClassroomCurriculum =
  buildUnifiedCurriculumForClassroom('train', 'KG3');

export const SPELLING_CURRICULA: Record<ClassroomId, SpellingClassroomCurriculum> = {
  honey: HONEY_KG1_SPELLING_CURRICULUM,
  ocean: OCEAN_KG2_SPELLING_CURRICULUM,
  fun: FUN_KG3_SPELLING_CURRICULUM,
  train: TRAIN_KG3_SPELLING_CURRICULUM,
};

export function getSpellingCurriculumForClassroom(
  classroomId: ClassroomId
): SpellingClassroomCurriculum {
  return SPELLING_CURRICULA[classroomId] ?? HONEY_KG1_SPELLING_CURRICULUM;
}

export function getSpellingDayLesson(
  classroomId: ClassroomId,
  day: number
): SpellingDayLesson | undefined {
  const curriculum = getSpellingCurriculumForClassroom(classroomId);
  return curriculum.days.find((d) => d.day === day);
}
