export type ClassroomId = 'honey' | 'ocean' | 'fun' | 'train';

export type SubjectId = 'english' | 'noor' | 'quran' | 'math';

export type TaskStatus =
  | 'not_started'
  | 'pending_review'
  | 'auto_approved'
  | 'teacher_approved';

export type BuildingId =
  | 'castle'
  | 'languages_tower'
  | 'reading_house'
  | 'dome_of_light'
  | 'numbers_city'
  | 'heroes_arena';

export type Gender = 'boy' | 'girl';

export interface AvatarConfig {
  gender: Gender;
  outfitColor: string;
  hairColor: string;
  headwearColor: string;
  backpackColor: string;
}

export interface TaskProgress {
  status: TaskStatus;
  updatedAt?: string;
  teacherNote?: string;
  reviewedBy?: string;
  recordingDataUrl?: string;
  score?: number;
}

export type DailyTasksMap = Record<SubjectId, TaskProgress>;

export interface StudentRecord {
  id: string; // e.g., "1001"
  pin: string; // 4-digit PIN e.g., "1234"
  name: string;
  classroomId: ClassroomId;
  avatar: AvatarConfig;
  stars: number;
  badges: string[];
  currentDay: number; // 1..10
  days: Record<number, DailyTasksMap>; // 1..10
}

export type StaffRole = 'teacher' | 'supervisor';

export interface StaffAccount {
  id: string;
  name: string;
  title: string;
  role: StaffRole;
  pin: string; // 4-digit PIN for demo access
  subjects: SubjectId[];
  classrooms: ClassroomId[];
}

export type UserSession =
  | { role: 'student'; studentId: string }
  | { role: 'staff'; staffId: string };

export interface ClassroomInfo {
  id: ClassroomId;
  name: string;
  grade: string;
  count: number;
  districtName: string;
  primaryColor: string;
  accentColor: string;
  description: string;
  spawnPos: [number, number];
}

export interface BuildingInfo {
  id: BuildingId;
  name: string;
  subtitle: string;
  subjectId?: SubjectId;
  position: [number, number];
  portalRadius: number;
  color: string;
  description: string;
}

export interface DayCurriculum {
  day: number;
  themeTitle: string;
  english: {
    letter: string;
    word: string;
    arabicMeaning: string;
    emoji: string;
    options: { letter: string; word: string }[];
  };
  noor: {
    lessonTitle: string;
    focusChars: string[];
    sampleWord: string;
    syllables: string[];
  };
  quran: {
    surahId: string;
    surahName: string;
    ayahRange: string;
    verses: string[];
    audioSlotKey: string;
  };
  math: {
    title: string;
    targetArabic: string;
    targetNumber: number;
    question: string;
    visualCountA: number;
    visualCountB: number;
    options: number[];
  };
}
