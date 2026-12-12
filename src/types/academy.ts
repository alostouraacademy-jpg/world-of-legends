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

export interface CloudRecordingSummary {
  bucket: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  sha256: string;
  uploadedAt: string;
  hasRecording: boolean;
}

export interface SubmissionMetaSummary {
  recitationMode?: 'recorded' | 'oral_direct';
  surahId?: string;
  ayahNumber?: number;
  ayahRange?: string;
  tappedSyllables?: number[];
}

export interface TaskProgress {
  status: TaskStatus;
  updatedAt?: string;
  lastSubmittedAt?: string;
  teacherNote?: string;
  reviewedBy?: string;
  reviewedByStaffId?: string;
  reviewedByRole?: StaffRole;
  reviewedAt?: string;
  reviewDecision?: 'approve' | 'return_for_review';
  recordingDataUrl?: string;
  recording?: CloudRecordingSummary;
  submissionMeta?: SubmissionMetaSummary;
  score?: number;
  awardedTier?: number;
  masteryVerified?: boolean;
  submissionRewardNote?: string;
  approvalStatusMeaning?: string;
}

export type DailyTasksMap = Record<SubjectId, TaskProgress>;

export interface StudentRecord {
  id: string; // e.g., "1001"
  pin?: string; // Legacy demo-only PIN; never populated from authenticated Firestore records
  authUid?: string;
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
  uid?: string;
  email?: string;
  name: string;
  title: string;
  role: StaffRole;
  pin?: string; // Legacy demo-only PIN; never populated for Firebase Auth staff
  subjects: SubjectId[];
  classrooms: ClassroomId[];
  claimsVersion?: number;
}

export interface TeacherUserSummary {
  uid: string;
  staffId: string;
  name: string;
  title: string;
  active: boolean;
  subjects: SubjectId[];
  classrooms: ClassroomId[];
  claimsVersion?: number;
}

export interface StaffSessionReviewEvent {
  id: string;
  studentId: string;
  studentName: string;
  classroomId: ClassroomId;
  day: number;
  subjectId: 'quran' | 'noor';
  decision: 'approve' | 'return_for_review';
  status: TaskStatus;
  starsAwarded: number;
  totalStars: number;
  reviewedBy: string;
  reviewedByRole: StaffRole;
  teacherNote: string;
  alreadyApproved: boolean;
  timestamp: string;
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
