export type ClassroomId = 'honey' | 'ocean' | 'fun' | 'train';

export type SubjectId = 'english' | 'noor' | 'quran' | 'math' | 'spelling';

export type TaskStatus =
  | 'not_started'
  | 'pending_review'
  | 'needs_practice'
  | 're_record_requested'
  | 'auto_approved'
  | 'teacher_approved';

export type SpellingEvaluation = 'mastered' | 'needs_practice' | 're_record';

export type SpellingReviewDecision = SpellingEvaluation;

export interface SpellingRecordingAttempt {
  attemptNumber: number;
  bucket: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  sha256: string;
  uploadedAt: string;
  submittedAt?: string;
  evaluation?: SpellingEvaluation;
  teacherNote?: string;
  noteUpdatedAt?: string;
  noteUpdatedBy?: string;
  reviewedBy?: string;
  reviewedByStaffId?: string;
  reviewedByRole?: StaffRole;
  reviewedAt?: string;
}

export interface SpellingReviewHistoryEntry {
  attemptNumber: number;
  decision: SpellingReviewDecision;
  status: TaskStatus;
  teacherNote: string;
  reviewedBy: string;
  reviewedByStaffId?: string;
  reviewedByRole: StaffRole;
  reviewedAt: string;
}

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
  lessonMode?: 'young_learners_day1_v1' | 'kubra_v1';
  curriculumTrack?: 'noor_kubra' | 'english_kubra';
  lessonTitle?: string;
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
  noteUpdatedAt?: string;
  noteUpdatedBy?: string;
  noteAttemptNumber?: number;
  reviewedBy?: string;
  reviewedByStaffId?: string;
  reviewedByRole?: StaffRole;
  reviewedAt?: string;
  reviewDecision?: 'approve' | 'return_for_review' | 'save_note' | SpellingReviewDecision;
  spellingEvaluation?: SpellingEvaluation;
  spellingLocked?: boolean;
  lastAttemptNumber?: number;
  attempts?: SpellingRecordingAttempt[];
  reviewHistory?: SpellingReviewHistoryEntry[];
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
  subjectId: 'quran' | 'noor' | 'spelling' | 'english';
  decision: 'approve' | 'return_for_review' | 'save_note' | SpellingReviewDecision;
  status: TaskStatus;
  starsAwarded: number;
  totalStars: number;
  reviewedBy: string;
  reviewedByRole: StaffRole;
  teacherNote: string;
  noteAttemptNumber?: number;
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

export type EnglishLessonType = 'new_letter' | 'review';

export type EnglishExerciseKind =
  | 'pick_word_by_letter'
  | 'match_uppercase_lowercase'
  | 'distinguish_case';

export interface EnglishWordItem {
  letter: string; // Capital letter (e.g. 'A')
  lowercase: string; // Small letter (e.g. 'a')
  word: string; // Approved word (e.g. 'Apple')
  arabicMeaning: string; // Arabic meaning (e.g. 'تفاحة')
  imageUrl: string; // Educational image path (local asset or approved URL)
  imageAlt: string;
  isTemporaryAsset: boolean;
  emoji?: string;
  letterAudioKey?: string;
  letterNameAudioKey?: string;
  wordAudioKey?: string;
}

export interface EnglishLetterGroup {
  letter: string;
  lowercase: string;
  letterAudioKey: string;
  letterNameAudioKey?: string;
  words: EnglishWordItem[];
}

export interface EnglishInteractiveExercise {
  id: string;
  kind: EnglishExerciseKind;
  promptAr: string;
  targetLetter: string;
  wordOptions?: {
    letter: string;
    lowercase: string;
    word: string;
    arabicMeaning: string;
    imageUrl?: string;
  }[];
  correctWord?: string;
  matchPairs?: { uppercase: string; lowercase: string }[];
  expectedCase?: 'capital' | 'small';
  caseChoices?: string[];
  correctChar?: string;
}

export interface ClassroomEnglishDayLesson {
  day: number;
  classroomId: ClassroomId;
  grade: string;
  lessonType: EnglishLessonType;
  isReviewDay: boolean;
  titleAr: string;
  subtitleAr: string;
  targetItem?: EnglishWordItem;
  targetItems?: EnglishWordItem[];
  targetLetters?: string[];
  letterGroups?: EnglishLetterGroup[];
  previousItems: EnglishWordItem[];
  activeItems: EnglishWordItem[];
  writingPractice: {
    enabled: boolean;
    uppercaseTargets: string[];
    lowercaseTargets: string[];
  };
  audioKeys: {
    letterAudioKey: string;
    wordAudioKey: string;
    letterNameAudioKey?: string;
    letterAudioKeys?: string[];
    letterNameAudioKeys?: string[];
    wordAudioKeys?: string[];
    reviewPhraseKey?: string;
    celebrationPhraseKey?: string;
    closingPhraseKey?: string;
  };
  exercises: EnglishInteractiveExercise[];
}

export interface EnglishClassroomCurriculum {
  classroomId: ClassroomId;
  grade: string;
  curriculumVersion: string;
  isCustomClassroomCurriculum: boolean;
  totalNewLetters: number;
  totalDays: number;
  reviewDays: number[];
  items: EnglishWordItem[];
  days: Record<number, ClassroomEnglishDayLesson>;
}

export type HoneyEnglishExerciseSubmission =
  | {
      id: string;
      kind: 'match_uppercase_lowercase';
      pairs: { uppercase: string; lowercase: string }[];
    }
  | {
      id: string;
      kind: 'pick_word_by_letter';
      targetLetter: string;
      selectedWord: string;
    }
  | {
      id: string;
      kind: 'distinguish_case';
      targetLetter: string;
      expectedCase: 'capital' | 'small';
      selectedChar: string;
    };

export interface HoneyEnglishStructuredAnswer {
  mode: 'honey_kg1_v1';
  exercises: HoneyEnglishExerciseSubmission[];
}

export interface OceanEnglishStructuredAnswer {
  mode: 'ocean_kg2_v1';
  exercises: HoneyEnglishExerciseSubmission[];
}

export type EnglishAutoAnswerPayload =
  | { letter: string }
  | HoneyEnglishStructuredAnswer
  | OceanEnglishStructuredAnswer;

export type YoungMathLessonType = 'number_intro' | 'skills_practice';

export type YoungMathExerciseKind =
  | 'count_and_choose'
  | 'choose_target_number'
  | 'addition_within_5'
  | 'compare_greater_smaller'
  | 'ordering_asc_desc'
  | 'prev_next_number';

export interface MathCountChooseExercise {
  id: string;
  kind: 'count_and_choose';
  promptAr: string;
  visualCount: number;
  options: readonly number[];
  correctNumber: number;
}

export interface MathChooseTargetNumberExercise {
  id: string;
  kind: 'choose_target_number';
  promptAr: string;
  targetNumber: number;
  options: readonly number[];
  correctNumber: number;
}

export interface MathAdditionWithin5Exercise {
  id: string;
  kind: 'addition_within_5';
  promptAr: string;
  leftCount: number;
  rightCount: number;
  options: readonly number[];
  correctSum: number;
}

export interface MathCompareGreaterSmallerExercise {
  id: string;
  kind: 'compare_greater_smaller';
  promptGreaterAr: string;
  promptSmallerAr: string;
  greaterPair: readonly [number, number];
  smallerPair: readonly [number, number];
  correctGreater: number;
  correctSmaller: number;
}

export interface MathOrderingAscDescExercise {
  id: string;
  kind: 'ordering_asc_desc';
  promptAscAr: string;
  promptDescAr: string;
  ascendingItems: readonly number[];
  descendingItems: readonly number[];
  correctAscending: readonly number[];
  correctDescending: readonly number[];
}

export interface MathPrevNextNumberExercise {
  id: string;
  kind: 'prev_next_number';
  promptPrevAr: string;
  promptNextAr: string;
  prevTarget: number;
  nextTarget: number;
  prevOptions: readonly number[];
  nextOptions: readonly number[];
  correctPrevious: number;
  correctNext: number;
}

export type MathInteractiveExercise =
  | MathCountChooseExercise
  | MathChooseTargetNumberExercise
  | MathAdditionWithin5Exercise
  | MathCompareGreaterSmallerExercise
  | MathOrderingAscDescExercise
  | MathPrevNextNumberExercise;

export interface ClassroomMathDayLesson {
  day: number;
  classroomId: ClassroomId;
  grade: string;
  lessonType: YoungMathLessonType;
  isSkillsPracticeDay: boolean;
  titleAr: string;
  subtitleAr: string;
  targetNumber?: number;
  targetArabic?: string;
  learnedNumbers: readonly number[];
  visualCount?: number;
  writingPractice: {
    enabled: boolean;
    targetNumber?: number;
    targetArabic?: string;
    traceTargets: readonly number[];
  };
  skillsCovered: readonly YoungMathExerciseKind[];
  exercises: readonly MathInteractiveExercise[];
}

export interface MathClassroomCurriculum {
  classroomId: ClassroomId;
  grade: string;
  curriculumVersion: string;
  isCustomClassroomCurriculum: boolean;
  totalDays: number;
  numberIntroDays: readonly number[];
  skillsPracticeDays: readonly number[];
  days: Record<number, ClassroomMathDayLesson>;
}

export type YoungLearnersMathExerciseSubmission =
  | {
      id: string;
      kind: 'count_and_choose';
      selectedNumber: number;
    }
  | {
      id: string;
      kind: 'choose_target_number';
      selectedNumber: number;
    }
  | {
      id: string;
      kind: 'addition_within_5';
      selectedNumber: number;
    }
  | {
      id: string;
      kind: 'compare_greater_smaller';
      greaterNumber: number;
      smallerNumber: number;
    }
  | {
      id: string;
      kind: 'ordering_asc_desc';
      ascending: number[];
      descending: number[];
    }
  | {
      id: string;
      kind: 'prev_next_number';
      previousNumber: number;
      nextNumber: number;
    };

export interface YoungLearnersMathStructuredAnswer {
  mode: 'young_math_v1';
  exercises: YoungLearnersMathExerciseSubmission[];
}

export type KG3MathExerciseSubmission =
  | {
      id: string;
      kind: 'count_and_choose';
      selectedNumber: number;
    }
  | {
      id: string;
      kind: 'choose_target_number';
      selectedNumber: number;
    }
  | {
      id: string;
      kind: 'addition_within_10';
      selectedNumber: number;
    }
  | {
      id: string;
      kind: 'subtraction_within_10';
      selectedNumber: number;
    }
  | {
      id: string;
      kind: 'compare_greater_smaller';
      greaterNumber: number;
      smallerNumber: number;
    }
  | {
      id: string;
      kind: 'ordering_asc_desc';
      ascending: number[];
      descending: number[];
    };

export interface KG3MathStructuredAnswer {
  mode: 'kg3_math_v1';
  exercises: KG3MathExerciseSubmission[];
}

export type MathAutoAnswerPayload =
  | { number: number }
  | YoungLearnersMathStructuredAnswer
  | KG3MathStructuredAnswer;

export interface SpellingDayLesson {
  day: number;
  classroomId: ClassroomId;
  titleAr: string;
  subtitleAr: string;
  googleDriveVideoUrl: string;
  focusLetters: readonly string[];
  sampleWords: readonly string[];
}

export interface SpellingClassroomCurriculum {
  classroomId: ClassroomId;
  grade: string;
  curriculumVersion: string;
  days: readonly SpellingDayLesson[];
}

export interface SpellingAccessSettings {
  maxOpenDay: number;
  openedDays: number[];
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface OpenSpellingDayResponse {
  opened: boolean;
  alreadyOpen: boolean;
  maxOpenDay: number;
  openedDays: number[];
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface SupervisorAcademyDaysResponse {
  success: boolean;
  action: 'open_day' | 'close_day' | 'get_status';
  day?: number;
  openedDays: number[];
  updatedAt: string | null;
  updatedByName: string | null;
}

