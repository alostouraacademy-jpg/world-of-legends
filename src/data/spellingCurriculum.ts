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

/**
 * مصدر المنهج الموحد للتهجي (١٠ أيام) لجميع الفصول الأربعة دون تكرار أو اختلاق نصوص.
 * تستخدم الفصول الأربعة الفيديوهات والترتيب نفسه مع اختلاف الهوية البصرية في الواجهة فقط.
 */
export const UNIFIED_SPELLING_DAYS: readonly UnifiedSpellingDayBase[] = Array.from(
  { length: 10 },
  (_, index) => {
    const day = index + 1;
    const dayAr = toArabicDayNumeral(day);
    return {
      day,
      titleAr: `درس التهجي — اليوم ${dayAr}`,
      subtitleAr: `فيديو التأسيس الصوتي ومحتوى درس التهجي لليوم ${dayAr}`,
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
    curriculumVersion: '2.0.0-unified',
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
