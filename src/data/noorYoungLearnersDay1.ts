import type { ClassroomId, SubjectId } from '../types/academy';

export const NOOR_DAY1_YOUNG_LEARNERS_DRIVE_FILE_ID =
  '1aZlZRk5aaIUphFklgBtb1Ss9Y9HtwOAu';

export const NOOR_DAY1_OCEAN_BAA_DRIVE_FILE_ID =
  '1HaE8MVYsNVob8sbGRzSKdS0z1C5iqxQA';

export interface NoorDay1VideoStep {
  id: 'alif' | 'baa';
  letterLabelAr: string;
  titleAr: string;
  descriptionAr: string;
  confirmButtonLabelAr: string;
  googleDriveFileId: string;
  googleDriveVideoUrl: string;
  googleDrivePreviewUrl: string;
}

export interface NoorDay1ImageAsset {
  id: 'alif' | 'baa';
  letterGlyph: string;
  titleAr: string;
  imageUrl: string;
  imageAlt: string;
}

export interface NoorDay1ClassroomConfig {
  day: 1;
  classroomId: 'honey' | 'ocean';
  titleAr: string;
  subtitleAr: string;
  recordingHeadingAr: string;
  recordingInstructionAr: string;
  videos: readonly NoorDay1VideoStep[];
  recordingImages: readonly NoorDay1ImageAsset[];
}

export const NOOR_DAY1_ALIF_VIDEO_STEP: NoorDay1VideoStep = {
  id: 'alif',
  letterLabelAr: 'حرف الألف (أ)',
  titleAr: 'فيديو حرف الألف مع العشرين حركة',
  descriptionAr:
    'شاهد فيديو حرف الألف كاملًا أولًا. إذا لم يعمل الفيديو داخل الإطار يمكنك فتحه في نافذة مستقلة ثم العودة لإكمال الدرس.',
  confirmButtonLabelAr: 'شاهدت الفيديو كاملًا — الانتقال إلى التسجيل',
  googleDriveFileId: NOOR_DAY1_YOUNG_LEARNERS_DRIVE_FILE_ID,
  googleDriveVideoUrl: `https://drive.google.com/file/d/${NOOR_DAY1_YOUNG_LEARNERS_DRIVE_FILE_ID}/view`,
  googleDrivePreviewUrl: `https://drive.google.com/file/d/${NOOR_DAY1_YOUNG_LEARNERS_DRIVE_FILE_ID}/preview`,
};

export const NOOR_DAY1_BAA_VIDEO_STEP: NoorDay1VideoStep = {
  id: 'baa',
  letterLabelAr: 'حرف الباء (ب)',
  titleAr: 'فيديو حرف الباء مع العشرين حركة',
  descriptionAr:
    'شاهد فيديو حرف الباء كاملًا الآن. إذا لم يعمل الفيديو داخل الإطار يمكنك فتحه في نافذة مستقلة ثم العودة للانتقال إلى التسجيل.',
  confirmButtonLabelAr: 'شاهدت فيديو الباء كاملًا — الانتقال إلى التسجيل',
  googleDriveFileId: NOOR_DAY1_OCEAN_BAA_DRIVE_FILE_ID,
  googleDriveVideoUrl: `https://drive.google.com/file/d/${NOOR_DAY1_OCEAN_BAA_DRIVE_FILE_ID}/view`,
  googleDrivePreviewUrl: `https://drive.google.com/file/d/${NOOR_DAY1_OCEAN_BAA_DRIVE_FILE_ID}/preview`,
};

export const NOOR_DAY1_ALIF_IMAGE_ASSET: NoorDay1ImageAsset = {
  id: 'alif',
  letterGlyph: 'أ',
  titleAr: 'لوحة حرف الألف مع العشرين حركة',
  imageUrl: '/assets/aistudio/IMG_8780_ffb66ae6.jpeg',
  imageAlt: 'لوحة حرف الألف مع العشرين حركة والأسد لدرس نور البيان اليوم الأول',
};

export const NOOR_DAY1_BAA_IMAGE_ASSET: NoorDay1ImageAsset = {
  id: 'baa',
  letterGlyph: 'ب',
  titleAr: 'لوحة حرف الباء مع العشرين حركة',
  imageUrl: '/assets/aistudio/IMG_8782_df7135a0.jpeg',
  imageAlt: 'لوحة صوت حرف الباء مع العشرين حركة والبقرة لدرس نور البيان اليوم الأول',
};

// Preserved baseline export for Honey KG1 & shared references
export const NOOR_DAY1_YOUNG_LEARNERS_LESSON = {
  day: 1,
  titleAr: 'حرف الألف مع العشرين حركة',
  subtitleAr: 'اليوم الأول — نور البيان للصغرى (العسل والمحيط)',
  googleDriveFileId: NOOR_DAY1_YOUNG_LEARNERS_DRIVE_FILE_ID,
  googleDriveVideoUrl: NOOR_DAY1_ALIF_VIDEO_STEP.googleDriveVideoUrl,
  googleDrivePreviewUrl: NOOR_DAY1_ALIF_VIDEO_STEP.googleDrivePreviewUrl,
  recordingImageUrl: NOOR_DAY1_ALIF_IMAGE_ASSET.imageUrl,
  recordingImageAlt: NOOR_DAY1_ALIF_IMAGE_ASSET.imageAlt,
} as const;

export const NOOR_DAY1_HONEY_LESSON: NoorDay1ClassroomConfig = {
  day: 1,
  classroomId: 'honey',
  titleAr: 'حرف الألف مع العشرين حركة',
  subtitleAr: 'اليوم الأول — نور البيان (فصل العسل KG1)',
  recordingHeadingAr: 'لوحة حرف الألف مع العشرين حركة',
  recordingInstructionAr:
    'انظر إلى لوحة الأسد وحرف الألف مع العشرين حركة وسجّل قراءتك ثم استمع وأرسل للمعلمة',
  videos: [NOOR_DAY1_ALIF_VIDEO_STEP],
  recordingImages: [NOOR_DAY1_ALIF_IMAGE_ASSET],
};

export const NOOR_DAY1_OCEAN_LESSON: NoorDay1ClassroomConfig = {
  day: 1,
  classroomId: 'ocean',
  titleAr: 'حرف الألف وحرف الباء مع العشرين حركة',
  subtitleAr: 'اليوم الأول — نور البيان (فصل المحيط KG2)',
  recordingHeadingAr: 'لوحتا حرف الألف وحرف الباء للتسجيل الصوتي',
  recordingInstructionAr:
    'تظهر لوحة حرف الألف ولوحة حرف الباء معًا أمامك طوال التسجيل — سجّل قراءتك ثم استمع وأرسل للمعلمة',
  videos: [
    {
      ...NOOR_DAY1_ALIF_VIDEO_STEP,
      confirmButtonLabelAr: 'شاهدت فيديو الألف كاملًا — الانتقال إلى فيديو الباء',
    },
    NOOR_DAY1_BAA_VIDEO_STEP,
  ],
  recordingImages: [NOOR_DAY1_ALIF_IMAGE_ASSET, NOOR_DAY1_BAA_IMAGE_ASSET],
};

export function getYoungLearnersNoorDay1Config(
  classroomId: ClassroomId | string
): NoorDay1ClassroomConfig {
  if (classroomId === 'ocean') {
    return NOOR_DAY1_OCEAN_LESSON;
  }
  return NOOR_DAY1_HONEY_LESSON;
}

export function isYoungLearnersClassroom(classroomId: ClassroomId | string): boolean {
  return classroomId === 'honey' || classroomId === 'ocean';
}

export function isYoungLearnersNoorDay1(
  classroomId: ClassroomId | string,
  day: number
): boolean {
  return day === 1 && isYoungLearnersClassroom(classroomId);
}

export function usesThreeWayEvaluation(
  subjectId: SubjectId | string,
  classroomId: ClassroomId | string,
  day: number
): boolean {
  if (subjectId === 'spelling') return true;
  if (subjectId === 'noor') return isYoungLearnersNoorDay1(classroomId, day);
  return false;
}
