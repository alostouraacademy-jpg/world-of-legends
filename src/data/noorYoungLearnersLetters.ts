import type { ClassroomId } from '../types/academy';
import {
  NOOR_DAY1_OCEAN_BAA_DRIVE_FILE_ID,
  NOOR_DAY1_BAA_IMAGE_ASSET,
  NOOR_DAY1_YOUNG_LEARNERS_DRIVE_FILE_ID,
  NOOR_DAY1_ALIF_IMAGE_ASSET,
} from './noorYoungLearnersDay1';

export type NoorYoungLetterId =
  | 'alif'
  | 'baa'
  | 'taa'
  | 'thaa'
  | 'jeem'
  | 'haa'
  | 'khaa'
  | 'dal'
  | 'dhal'
  | 'raa'
  | 'zay'
  | 'seen'
  | 'sheen'
  | 'saad'
  | 'daad'
  | 'taa_emphatic'
  | 'ain'
  | 'zaa_emphatic'
  | 'ghayn'
  | 'faa';

export interface NoorLetterAsset {
  id: NoorYoungLetterId;
  letterGlyph: string;
  nameAr: string;
  labelAr: string;
  videoTitleAr: string;
  videoDescriptionAr: string;
  boardTitleAr: string;
  googleDriveFileId: string;
  googleDriveVideoUrl: string;
  googleDrivePreviewUrl: string;
  imageUrl: string;
  imageAlt: string;
}

function buildLetterAsset(params: {
  id: NoorYoungLetterId;
  letterGlyph: string;
  nameAr: string;
  googleDriveFileId: string;
  imageUrl: string;
  imageAlt: string;
}): NoorLetterAsset {
  return {
    id: params.id,
    letterGlyph: params.letterGlyph,
    nameAr: params.nameAr,
    labelAr: `حرف ${params.nameAr} (${params.letterGlyph})`,
    videoTitleAr: `فيديو حرف ${params.nameAr} مع العشرين حركة`,
    videoDescriptionAr: `شاهد فيديو حرف ${params.nameAr} كاملًا أولًا. إذا لم يعمل الفيديو داخل الإطار يمكنك فتحه في نافذة مستقلة ثم العودة لإكمال الدرس.`,
    boardTitleAr: `لوحة حرف ${params.nameAr} مع العشرين حركة`,
    googleDriveFileId: params.googleDriveFileId,
    googleDriveVideoUrl: `https://drive.google.com/file/d/${params.googleDriveFileId}/view`,
    googleDrivePreviewUrl: `https://drive.google.com/file/d/${params.googleDriveFileId}/preview`,
    imageUrl: params.imageUrl,
    imageAlt: params.imageAlt,
  };
}

export const NOOR_YOUNG_LETTER_ASSETS: Record<NoorYoungLetterId, NoorLetterAsset> = {
  alif: buildLetterAsset({
    id: 'alif',
    letterGlyph: 'أ',
    nameAr: 'الألف',
    googleDriveFileId: NOOR_DAY1_YOUNG_LEARNERS_DRIVE_FILE_ID,
    imageUrl: NOOR_DAY1_ALIF_IMAGE_ASSET.imageUrl,
    imageAlt: NOOR_DAY1_ALIF_IMAGE_ASSET.imageAlt,
  }),
  baa: buildLetterAsset({
    id: 'baa',
    letterGlyph: 'ب',
    nameAr: 'الباء',
    googleDriveFileId: NOOR_DAY1_OCEAN_BAA_DRIVE_FILE_ID,
    imageUrl: NOOR_DAY1_BAA_IMAGE_ASSET.imageUrl,
    imageAlt: NOOR_DAY1_BAA_IMAGE_ASSET.imageAlt,
  }),
  taa: buildLetterAsset({
    id: 'taa',
    letterGlyph: 'ت',
    nameAr: 'التاء',
    googleDriveFileId: '17HczoIfe3BPQZUX0CvOrsaDgywN5r2BK',
    imageUrl: '/assets/aistudio/IMG_8917_05927b21.jpeg',
    imageAlt: 'لوحة صوت حرف التاء مع العشرين حركة والتمساح',
  }),
  thaa: buildLetterAsset({
    id: 'thaa',
    letterGlyph: 'ث',
    nameAr: 'الثاء',
    googleDriveFileId: '1L5HMTr8PGR7x2sX5sOVh87Yzn6EcUj2W',
    imageUrl: '/assets/aistudio/IMG_8918_4b0d1ee6.jpeg',
    imageAlt: 'لوحة صوت حرف الثاء مع العشرين حركة والثعلب',
  }),
  jeem: buildLetterAsset({
    id: 'jeem',
    letterGlyph: 'ج',
    nameAr: 'الجيم',
    googleDriveFileId: '1gQO15B-ICqCvHvgm5rGfcbuqoxgFukiM',
    imageUrl: '/assets/aistudio/IMG_8919_44261123.jpeg',
    imageAlt: 'لوحة صوت حرف الجيم مع العشرين حركة والجمل',
  }),
  haa: buildLetterAsset({
    id: 'haa',
    letterGlyph: 'ح',
    nameAr: 'الحاء',
    googleDriveFileId: '1J4Rkd9J68y0P7myipmrEpUeVIeNiHWNn',
    imageUrl: '/assets/aistudio/IMG_8920_cde9bb06.jpeg',
    imageAlt: 'لوحة صوت حرف الحاء مع العشرين حركة والحصان',
  }),
  khaa: buildLetterAsset({
    id: 'khaa',
    letterGlyph: 'خ',
    nameAr: 'الخاء',
    googleDriveFileId: '10qmQL7lmno1Cdo2-_LjS7MjTJqvxP0Vy',
    imageUrl: '/assets/aistudio/IMG_8921_6c3ccade.jpeg',
    imageAlt: 'لوحة صوت حرف الخاء مع العشرين حركة والخروف',
  }),
  dal: buildLetterAsset({
    id: 'dal',
    letterGlyph: 'د',
    nameAr: 'الدال',
    googleDriveFileId: '1MiRPntOtw8F3pJcAMv0AARz00vz8Radu',
    imageUrl: '/assets/aistudio/IMG_8922_f5c22cf1.jpeg',
    imageAlt: 'لوحة صوت حرف الدال مع العشرين حركة والديك',
  }),
  dhal: buildLetterAsset({
    id: 'dhal',
    letterGlyph: 'ذ',
    nameAr: 'الذال',
    googleDriveFileId: '1XV7-41xbCmUeyQz9uk0BjYGDJ_xVvYyL',
    imageUrl: '/assets/aistudio/IMG_8923_3bf1351d.jpeg',
    imageAlt: 'لوحة صوت حرف الذال مع العشرين حركة والذئب',
  }),
  raa: buildLetterAsset({
    id: 'raa',
    letterGlyph: 'ر',
    nameAr: 'الراء',
    googleDriveFileId: '13MmIzL4MGk43BT2Cn61Ggz2lPYHRUXoy',
    imageUrl: '/assets/aistudio/IMG_8924_e056ea32.jpeg',
    imageAlt: 'لوحة صوت حرف الراء مع العشرين حركة والليمور',
  }),
  zay: buildLetterAsset({
    id: 'zay',
    letterGlyph: 'ز',
    nameAr: 'الزاي',
    googleDriveFileId: '1cyTxRHP6P06JYxRF7dm8ZY3OzIgTSeD6',
    imageUrl: '/assets/aistudio/IMG_9027_f0d49cc9.jpeg',
    imageAlt: 'لوحة صوت حرف الزاي مع العشرين حركة والزرافة',
  }),
  seen: buildLetterAsset({
    id: 'seen',
    letterGlyph: 'س',
    nameAr: 'السين',
    googleDriveFileId: '1JrWZLVTPdFmDHm1cEMLIBMwxfN5i8rAi',
    imageUrl: '/assets/aistudio/IMG_9028_a4958fe0.jpeg',
    imageAlt: 'لوحة صوت حرف السين مع العشرين حركة والسلحفاة',
  }),
  sheen: buildLetterAsset({
    id: 'sheen',
    letterGlyph: 'ش',
    nameAr: 'الشين',
    googleDriveFileId: '1ff6hFjFw2vNkN6Execd804XmcMc7x5-k',
    imageUrl: '/assets/aistudio/IMG_9038_fbd6d659.jpeg',
    imageAlt: 'لوحة صوت حرف الشين مع العشرين حركة والقرد',
  }),
  saad: buildLetterAsset({
    id: 'saad',
    letterGlyph: 'ص',
    nameAr: 'الصاد',
    googleDriveFileId: '1HA1GvYUIKOjxly2JPV-eyi5z1Zay-w3M',
    imageUrl: '/assets/aistudio/IMG_9039_a45fdc89.jpeg',
    imageAlt: 'لوحة صوت حرف الصاد مع العشرين حركة والنسر',
  }),
  daad: buildLetterAsset({
    id: 'daad',
    letterGlyph: 'ض',
    nameAr: 'الضاد',
    googleDriveFileId: '1cACRhViTZx5gShnHByQGZ5tKjvhDoMNH',
    imageUrl: '/assets/aistudio/IMG_9045_17f66fa8.jpeg',
    imageAlt: 'لوحة صوت حرف الضاد مع العشرين حركة والضفدع',
  }),
  taa_emphatic: buildLetterAsset({
    id: 'taa_emphatic',
    letterGlyph: 'ط',
    nameAr: 'الطاء',
    googleDriveFileId: '153_o5jvJHJZFDj6adsZfw_73bc2MkNCE',
    imageUrl: '/assets/aistudio/IMG_9046_b5e1a6df.jpeg',
    imageAlt: 'لوحة صوت حرف الطاء مع العشرين حركة والطاووس',
  }),
  ain: buildLetterAsset({
    id: 'ain',
    letterGlyph: 'ع',
    nameAr: 'العين',
    googleDriveFileId: '1H95ZEXG8ZvxIafTxsAX-SsMp24hmN8q5',
    imageUrl: '/assets/aistudio/IMG_9060_246b6977.jpeg',
    imageAlt: 'لوحة صوت حرف العين مع العشرين حركة والعنكبوت',
  }),
  zaa_emphatic: buildLetterAsset({
    id: 'zaa_emphatic',
    letterGlyph: 'ظ',
    nameAr: 'الظاء',
    googleDriveFileId: '1ho-_ogrQftCFPcyDIoG_gngjWjptvtd6',
    imageUrl: '/assets/aistudio/IMG_9059_cbfd44d1.jpeg',
    imageAlt: 'لوحة صوت حرف الظاء مع العشرين حركة والظبي',
  }),
  ghayn: buildLetterAsset({
    id: 'ghayn',
    letterGlyph: 'غ',
    nameAr: 'الغين',
    googleDriveFileId: '1L_3u9gplqFlXiRhCZfVFbliR4d2_Kagv',
    imageUrl: '/assets/aistudio/IMG_9068_f09afb9b.jpeg',
    imageAlt: 'لوحة صوت حرف الغين مع العشرين حركة والغزال',
  }),
  faa: buildLetterAsset({
    id: 'faa',
    letterGlyph: 'ف',
    nameAr: 'الفاء',
    googleDriveFileId: '1xQMbbymk0b_vUkf24nV9u2jM4UiGLP3S',
    imageUrl: '/assets/aistudio/IMG_9069_60dbc818.jpeg',
    imageAlt: 'لوحة صوت حرف الفاء مع العشرين حركة والفيل',
  }),
};

export interface NoorYoungDayConfig {
  day: number;
  classroomId: 'honey' | 'ocean';
  titleAr: string;
  subtitleAr: string;
  recordingHeadingAr: string;
  recordingInstructionAr: string;
  letters: readonly NoorLetterAsset[];
}

export const HONEY_NOOR_EXTENDED_DAYS: Record<number, NoorYoungDayConfig> = {
  2: makeHoneyConfig(2, 'baa'),
  3: makeHoneyConfig(3, 'taa'),
  4: makeHoneyConfig(4, 'thaa'),
  5: makeHoneyConfig(5, 'jeem'),
  6: makeHoneyConfig(6, 'haa'),
  7: makeHoneyConfig(7, 'khaa'),
  8: makeHoneyConfig(8, 'dal'),
  9: makeHoneyConfig(9, 'dhal'),
  10: makeHoneyConfig(10, 'raa'),
};

export const OCEAN_NOOR_EXTENDED_DAYS: Record<number, NoorYoungDayConfig> = {
  2: makeOceanConfig(2, 'taa', 'thaa'),
  3: makeOceanConfig(3, 'jeem', 'haa'),
  4: makeOceanConfig(4, 'khaa', 'dal'),
  5: makeOceanConfig(5, 'dhal', 'raa'),
  6: makeOceanConfig(6, 'zay', 'seen'),
  7: makeOceanConfig(7, 'sheen', 'saad'),
  8: makeOceanConfig(8, 'daad', 'taa_emphatic'),
  9: makeOceanConfig(9, 'zaa_emphatic', 'ain'),
  10: makeOceanConfig(10, 'ghayn', 'faa'),
};

function makeHoneyConfig(day: number, letterId: NoorYoungLetterId): NoorYoungDayConfig {
  const asset = NOOR_YOUNG_LETTER_ASSETS[letterId];
  return {
    day,
    classroomId: 'honey',
    titleAr: `حرف ${asset.nameAr} مع العشرين حركة`,
    subtitleAr: `اليوم ${day} — نور البيان (فصل العسل KG1)`,
    recordingHeadingAr: asset.boardTitleAr,
    recordingInstructionAr: `انظر إلى لوحة حرف ${asset.nameAr} مع العشرين حركة وسجّل قراءتك ثم استمع وأرسل للمعلمة`,
    letters: [asset],
  };
}

function makeOceanConfig(
  day: number,
  firstId: NoorYoungLetterId,
  secondId: NoorYoungLetterId
): NoorYoungDayConfig {
  const first = NOOR_YOUNG_LETTER_ASSETS[firstId];
  const second = NOOR_YOUNG_LETTER_ASSETS[secondId];
  return {
    day,
    classroomId: 'ocean',
    titleAr: `حرف ${first.nameAr} وحرف ${second.nameAr} مع العشرين حركة`,
    subtitleAr: `اليوم ${day} — نور البيان (فصل المحيط KG2)`,
    recordingHeadingAr: `لوحتا حرف ${first.nameAr} وحرف ${second.nameAr} للتسجيل الصوتي`,
    recordingInstructionAr: `تظهر لوحة حرف ${first.nameAr} ولوحة حرف ${second.nameAr} معًا أمامك طوال التسجيل — سجّل قراءتك ثم استمع وأرسل للمعلمة`,
    letters: [first, second],
  };
}

export function isYoungLearnersNoorExtendedDay(
  classroomId: ClassroomId | string,
  day: number
): boolean {
  if (!Number.isInteger(day)) return false;
  if (classroomId === 'honey') return day >= 2 && day <= 10;
  if (classroomId === 'ocean') return day >= 2 && day <= 10;
  return false;
}

export function getYoungLearnersNoorExtendedConfig(
  classroomId: ClassroomId | string,
  day: number
): NoorYoungDayConfig | null {
  if (!isYoungLearnersNoorExtendedDay(classroomId, day)) return null;
  if (classroomId === 'honey') return HONEY_NOOR_EXTENDED_DAYS[day] ?? null;
  if (classroomId === 'ocean') return OCEAN_NOOR_EXTENDED_DAYS[day] ?? null;
  return null;
}

export function getYoungLearnersNoorExtendedTitleAr(
  classroomId: ClassroomId | string,
  day: number
): string | null {
  return getYoungLearnersNoorExtendedConfig(classroomId, day)?.titleAr ?? null;
}

export function getYoungLearnersNoorMaxConfiguredDay(
  classroomId: ClassroomId | string
): number {
  if (classroomId === 'honey') return 10;
  if (classroomId === 'ocean') return 10;
  return 0;
}

export function getYoungLearnersNoorShortLabel(
  classroomId: ClassroomId | string,
  day: number
): string | null {
  if (day === 1) {
    if (classroomId === 'honey') return 'أ';
    if (classroomId === 'ocean') return 'أ، ب';
    return null;
  }
  const cfg = getYoungLearnersNoorExtendedConfig(classroomId, day);
  if (!cfg) return null;
  return cfg.letters.map((l) => l.letterGlyph).join('، ');
}
