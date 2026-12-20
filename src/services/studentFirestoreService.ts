import type { Auth } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  where,
  type DocumentData,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  AvatarConfig,
  ClassroomId,
  CloudRecordingSummary,
  DailyTasksMap,
  SpellingEvaluation,
  SpellingRecordingAttempt,
  SpellingReviewHistoryEntry,
  StudentRecord,
  SubjectId,
  SubmissionMetaSummary,
  TaskProgress,
  TaskStatus,
} from '../types/academy';
import { isEnglishKubraClassroom } from '../data/englishKubraCurriculum';
import { createEmptyDaysMap } from './authSessionService';
import { getFirebaseAuth, getFirebaseDb } from './firebaseClient';

const LEGACY_STUDENTS_STORAGE_KEY = 'wol_academy_students_v1';

const VALID_CLASSROOMS: ReadonlySet<ClassroomId> = new Set([
  'honey',
  'ocean',
  'fun',
  'train',
]);

const VALID_SUBJECTS: ReadonlySet<SubjectId> = new Set([
  'english',
  'noor',
  'quran',
  'math',
  'spelling',
]);

const VALID_TASK_STATUSES: ReadonlySet<TaskStatus> = new Set([
  'not_started',
  'pending_review',
  'needs_practice',
  're_record_requested',
  'auto_approved',
  'teacher_approved',
]);

export interface LegacyLocalConflictReport {
  hasConflict: boolean;
  localStars: number;
  firestoreStars: number;
  localCompletedOrPendingCount: number;
  firestoreCompletedOrPendingCount: number;
  hasLocalAudioRecordings: boolean;
  message: string;
}

export class StudentFirestoreError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'StudentFirestoreError';
    this.code = code;
  }
}

function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);
}

export function sanitizeAvatar(raw: unknown): AvatarConfig {
  const fallback: AvatarConfig = {
    gender: 'boy',
    outfitColor: '#2563EB',
    hairColor: '#27272A',
    headwearColor: '#F59E0B',
    backpackColor: '#F97316',
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }
  const av = raw as Record<string, unknown>;
  return {
    gender: av.gender === 'girl' ? 'girl' : 'boy',
    outfitColor: isValidHexColor(av.outfitColor)
      ? av.outfitColor
      : fallback.outfitColor,
    hairColor: isValidHexColor(av.hairColor) ? av.hairColor : fallback.hairColor,
    headwearColor: isValidHexColor(av.headwearColor)
      ? av.headwearColor
      : fallback.headwearColor,
    backpackColor: isValidHexColor(av.backpackColor)
      ? av.backpackColor
      : fallback.backpackColor,
  };
}

export function formatFirestoreTimestamp(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) {
    return value.trim();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: unknown }).toDate === 'function'
  ) {
    try {
      const date = (value as { toDate: () => Date }).toDate();
      return date instanceof Date && !Number.isNaN(date.getTime())
        ? date.toISOString()
        : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function mapRecordingMetaSummary(
  rawMeta: unknown
): CloudRecordingSummary | undefined {
  if (!rawMeta || typeof rawMeta !== 'object' || Array.isArray(rawMeta)) {
    return undefined;
  }
  const meta = rawMeta as Record<string, unknown>;
  // Never copy storagePath, objectPath, bucket keys, or uploadedByUid into client records
  const sha256 = typeof meta.sha256 === 'string' ? meta.sha256.trim() : '';
  const mimeType = typeof meta.mimeType === 'string' ? meta.mimeType.trim() : '';
  const sizeBytes =
    typeof meta.sizeBytes === 'number' && Number.isFinite(meta.sizeBytes)
      ? meta.sizeBytes
      : 0;
  const durationSec =
    typeof meta.durationSec === 'number' && Number.isFinite(meta.durationSec)
      ? meta.durationSec
      : 0;

  if (!sha256 || !mimeType || sizeBytes <= 0 || durationSec <= 0) {
    return undefined;
  }

  return {
    bucket:
      typeof meta.bucket === 'string' && meta.bucket.trim()
        ? meta.bucket.trim()
        : 'student-recordings',
    mimeType,
    sizeBytes,
    durationSec,
    sha256,
    uploadedAt:
      formatFirestoreTimestamp(meta.uploadedAt) ?? new Date(0).toISOString(),
    hasRecording: true,
  };
}

function mapSubmissionMetaSummary(
  rawMeta: unknown
): SubmissionMetaSummary | undefined {
  if (!rawMeta || typeof rawMeta !== 'object' || Array.isArray(rawMeta)) {
    return undefined;
  }
  const meta = rawMeta as Record<string, unknown>;
  const recitationMode =
    meta.recitationMode === 'recorded' || meta.recitationMode === 'oral_direct'
      ? meta.recitationMode
      : undefined;
  const surahId =
    typeof meta.surahId === 'string' ? meta.surahId.trim() : undefined;
  const ayahNumber =
    typeof meta.ayahNumber === 'number' && Number.isInteger(meta.ayahNumber)
      ? meta.ayahNumber
      : undefined;
  const ayahRange =
    typeof meta.ayahRange === 'string' ? meta.ayahRange.trim() : undefined;
  const tappedSyllables = Array.isArray(meta.tappedSyllables)
    ? meta.tappedSyllables.filter(
        (n): n is number => typeof n === 'number' && Number.isInteger(n)
      )
    : undefined;

  const lessonMode =
    meta.lessonMode === 'young_learners_day1_v1'
      ? 'young_learners_day1_v1'
      : meta.lessonMode === 'kubra_v1'
      ? 'kubra_v1'
      : undefined;
  const curriculumTrack =
    meta.curriculumTrack === 'noor_kubra'
      ? 'noor_kubra'
      : meta.curriculumTrack === 'english_kubra'
      ? 'english_kubra'
      : undefined;
  const lessonTitle =
    typeof meta.lessonTitle === 'string' && meta.lessonTitle.trim()
      ? meta.lessonTitle.trim()
      : undefined;

  if (
    !recitationMode &&
    !surahId &&
    ayahNumber === undefined &&
    !ayahRange &&
    !lessonMode &&
    !curriculumTrack &&
    !lessonTitle &&
    (!tappedSyllables || tappedSyllables.length === 0)
  ) {
    return undefined;
  }

  return {
    recitationMode,
    surahId,
    ayahNumber,
    ayahRange,
    tappedSyllables,
    lessonMode,
    curriculumTrack,
    lessonTitle,
  };
}

function mapSpellingAttempts(
  rawAttempts: unknown
): SpellingRecordingAttempt[] | undefined {
  if (!Array.isArray(rawAttempts) || rawAttempts.length === 0) {
    return undefined;
  }
  const mapped: SpellingRecordingAttempt[] = [];
  for (const item of rawAttempts) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    const attemptNumber =
      typeof rec.attemptNumber === 'number' &&
      Number.isInteger(rec.attemptNumber) &&
      rec.attemptNumber >= 1
        ? rec.attemptNumber
        : mapped.length + 1;
    const sha256 = typeof rec.sha256 === 'string' ? rec.sha256.trim() : '';
    const mimeType = typeof rec.mimeType === 'string' ? rec.mimeType.trim() : '';
    const sizeBytes =
      typeof rec.sizeBytes === 'number' && Number.isFinite(rec.sizeBytes)
        ? rec.sizeBytes
        : 0;
    const durationSec =
      typeof rec.durationSec === 'number' && Number.isFinite(rec.durationSec)
        ? rec.durationSec
        : 0;
    if (!sha256 || !mimeType || sizeBytes <= 0 || durationSec <= 0) continue;

    // Never include storagePath or uploadedByUid in client records
    mapped.push({
      attemptNumber,
      bucket:
        typeof rec.bucket === 'string' && rec.bucket.trim()
          ? rec.bucket.trim()
          : 'student-recordings',
      mimeType,
      sizeBytes,
      durationSec,
      sha256,
      uploadedAt:
        formatFirestoreTimestamp(rec.uploadedAt) ?? new Date(0).toISOString(),
      submittedAt: formatFirestoreTimestamp(rec.submittedAt),
      evaluation:
        rec.evaluation === 'mastered' ||
        rec.evaluation === 'needs_practice' ||
        rec.evaluation === 're_record'
          ? rec.evaluation
          : undefined,
      teacherNote:
        typeof rec.teacherNote === 'string' ? rec.teacherNote : undefined,
      noteUpdatedAt: formatFirestoreTimestamp(rec.noteUpdatedAt),
      noteUpdatedBy:
        typeof rec.noteUpdatedBy === 'string' ? rec.noteUpdatedBy : undefined,
      reviewedBy:
        typeof rec.reviewedBy === 'string' ? rec.reviewedBy : undefined,
      reviewedByStaffId:
        typeof rec.reviewedByStaffId === 'string'
          ? rec.reviewedByStaffId
          : undefined,
      reviewedByRole:
        rec.reviewedByRole === 'teacher' || rec.reviewedByRole === 'supervisor'
          ? rec.reviewedByRole
          : undefined,
      reviewedAt: formatFirestoreTimestamp(rec.reviewedAt),
    });
  }
  return mapped.length > 0 ? mapped : undefined;
}

function mapSpellingReviewHistory(
  rawHistory: unknown
): SpellingReviewHistoryEntry[] | undefined {
  if (!Array.isArray(rawHistory) || rawHistory.length === 0) {
    return undefined;
  }
  const mapped: SpellingReviewHistoryEntry[] = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (
      rec.decision !== 'mastered' &&
      rec.decision !== 'needs_practice' &&
      rec.decision !== 're_record'
    ) {
      continue;
    }
    const status: TaskStatus =
      typeof rec.status === 'string' &&
      VALID_TASK_STATUSES.has(rec.status as TaskStatus)
        ? (rec.status as TaskStatus)
        : rec.decision === 'mastered'
        ? 'teacher_approved'
        : rec.decision === 'needs_practice'
        ? 'needs_practice'
        : 're_record_requested';

    mapped.push({
      attemptNumber:
        typeof rec.attemptNumber === 'number' &&
        Number.isInteger(rec.attemptNumber) &&
        rec.attemptNumber >= 1
          ? rec.attemptNumber
          : 1,
      decision: rec.decision,
      status,
      teacherNote:
        typeof rec.teacherNote === 'string' ? rec.teacherNote : '',
      reviewedBy:
        typeof rec.reviewedBy === 'string' ? rec.reviewedBy : 'المعلمة',
      reviewedByStaffId:
        typeof rec.reviewedByStaffId === 'string'
          ? rec.reviewedByStaffId
          : undefined,
      reviewedByRole:
        rec.reviewedByRole === 'supervisor' ? 'supervisor' : 'teacher',
      reviewedAt:
        formatFirestoreTimestamp(rec.reviewedAt) ?? new Date(0).toISOString(),
    });
  }
  return mapped.length > 0 ? mapped : undefined;
}

export function mapSubmissionDocToTaskProgress(data: DocumentData): {
  day: number;
  subjectId: SubjectId;
  progress: TaskProgress;
} | null {
  const day = data.day;
  const subjectId = data.subjectId;
  if (
    typeof day !== 'number' ||
    !Number.isInteger(day) ||
    day < 1 ||
    day > 10 ||
    typeof subjectId !== 'string' ||
    !VALID_SUBJECTS.has(subjectId as SubjectId)
  ) {
    return null;
  }

  const rawStatus = data.status;
  const status: TaskStatus =
    typeof rawStatus === 'string' &&
    VALID_TASK_STATUSES.has(rawStatus as TaskStatus)
      ? (rawStatus as TaskStatus)
      : 'not_started';

  const recording = mapRecordingMetaSummary(data.recordingMeta);
  const submissionMeta = mapSubmissionMetaSummary(data.submissionMeta);
  const attempts = mapSpellingAttempts(data.attempts);
  const reviewHistory = mapSpellingReviewHistory(data.reviewHistory);
  const spellingEvaluation: SpellingEvaluation | undefined =
    data.spellingEvaluation === 'mastered' ||
    data.spellingEvaluation === 'needs_practice' ||
    data.spellingEvaluation === 're_record'
      ? data.spellingEvaluation
      : undefined;

  const progress: TaskProgress = {
    status,
    updatedAt: formatFirestoreTimestamp(data.updatedAt),
    lastSubmittedAt: formatFirestoreTimestamp(data.lastSubmittedAt),
    teacherNote:
      typeof data.teacherNote === 'string' ? data.teacherNote : undefined,
    noteUpdatedAt: formatFirestoreTimestamp(data.noteUpdatedAt),
    noteUpdatedBy:
      typeof data.noteUpdatedBy === 'string' ? data.noteUpdatedBy : undefined,
    noteAttemptNumber:
      typeof data.noteAttemptNumber === 'number' &&
      Number.isInteger(data.noteAttemptNumber)
        ? data.noteAttemptNumber
        : undefined,
    reviewedBy:
      typeof data.reviewedBy === 'string' ? data.reviewedBy : undefined,
    reviewedByStaffId:
      typeof data.reviewedByStaffId === 'string'
        ? data.reviewedByStaffId
        : undefined,
    reviewedByRole:
      data.reviewedByRole === 'teacher' || data.reviewedByRole === 'supervisor'
        ? data.reviewedByRole
        : undefined,
    reviewedAt: formatFirestoreTimestamp(data.reviewedAt),
    reviewDecision:
      data.reviewDecision === 'approve' ||
      data.reviewDecision === 'return_for_review' ||
      data.reviewDecision === 'save_note' ||
      data.reviewDecision === 'mastered' ||
      data.reviewDecision === 'needs_practice' ||
      data.reviewDecision === 're_record'
        ? data.reviewDecision
        : undefined,
    spellingEvaluation,
    spellingLocked:
      typeof data.spellingLocked === 'boolean'
        ? data.spellingLocked
        : undefined,
    lastAttemptNumber:
      typeof data.lastAttemptNumber === 'number' &&
      Number.isInteger(data.lastAttemptNumber)
        ? data.lastAttemptNumber
        : attempts?.length,
    attempts,
    reviewHistory,
    recording,
    submissionMeta,
    score: typeof data.score === 'number' ? data.score : undefined,
    awardedTier:
      typeof data.awardedTier === 'number' ? data.awardedTier : undefined,
    masteryVerified:
      typeof data.masteryVerified === 'boolean'
        ? data.masteryVerified
        : undefined,
    submissionRewardNote:
      typeof data.submissionRewardNote === 'string'
        ? data.submissionRewardNote
        : undefined,
    approvalStatusMeaning:
      typeof data.approvalStatusMeaning === 'string'
        ? data.approvalStatusMeaning
        : undefined,
  };

  return {
    day,
    subjectId: subjectId as SubjectId,
    progress,
  };
}

export function buildStudentRecordFromFirestore(params: {
  uid: string;
  studentId: string;
  studentData: DocumentData;
  submissionsDocs: DocumentData[];
}): StudentRecord {
  const { uid, studentId, studentData, submissionsDocs } = params;

  if (
    studentData.id !== studentId ||
    studentData.authUid !== uid ||
    typeof studentData.classroomId !== 'string' ||
    !VALID_CLASSROOMS.has(studentData.classroomId as ClassroomId)
  ) {
    throw new StudentFirestoreError(
      'STUDENT_OWNERSHIP_MISMATCH',
      'بيانات ملف الطالب في Firestore غير متطابقة مع الهوية المصرح بها.'
    );
  }

  const days: Record<number, DailyTasksMap> = createEmptyDaysMap();
  for (const rawSub of submissionsDocs) {
    // Defense-in-depth: ignore any document that does not strictly belong to the active student
    if (
      rawSub.studentId !== studentId ||
      rawSub.authUid !== uid ||
      rawSub.classroomId !== studentData.classroomId
    ) {
      continue;
    }
    const parsed = mapSubmissionDocToTaskProgress(rawSub);
    if (!parsed) continue;
    days[parsed.day][parsed.subjectId] = parsed.progress;
  }

  const stars =
    typeof studentData.stars === 'number' &&
    Number.isInteger(studentData.stars) &&
    studentData.stars >= 0
      ? studentData.stars
      : 0;

  const badges = Array.isArray(studentData.badges)
    ? studentData.badges.filter((b): b is string => typeof b === 'string')
    : [];

  const currentDay =
    typeof studentData.currentDay === 'number' &&
    Number.isInteger(studentData.currentDay) &&
    studentData.currentDay >= 1 &&
    studentData.currentDay <= 10
      ? studentData.currentDay
      : 1;

  return {
    id: studentId,
    authUid: uid,
    name:
      typeof studentData.name === 'string' && studentData.name.trim()
        ? studentData.name.trim()
        : `طالب #${studentId}`,
    classroomId: studentData.classroomId as ClassroomId,
    avatar: sanitizeAvatar(studentData.avatar),
    stars,
    badges,
    currentDay,
    days,
  };
}

function countNonStartedTasks(days: Record<number, DailyTasksMap> | undefined): {
  activeTasks: number;
  hasLocalAudio: boolean;
} {
  if (!days || typeof days !== 'object') {
    return { activeTasks: 0, hasLocalAudio: false };
  }
  let activeTasks = 0;
  let hasLocalAudio = false;
  for (let d = 1; d <= 10; d++) {
    const dayMap = days[d];
    if (!dayMap) continue;
    for (const subj of ['english', 'noor', 'quran', 'math'] as const) {
      const task = dayMap[subj];
      if (!task) continue;
      if (task.status && task.status !== 'not_started') {
        activeTasks++;
      }
      if (typeof task.recordingDataUrl === 'string' && task.recordingDataUrl.trim()) {
        hasLocalAudio = true;
      }
    }
  }
  return { activeTasks, hasLocalAudio };
}

/**
 * Read-only inspection of legacy localStorage for conflict reporting ONLY.
 * Never mutates, deletes, or overwrites either localStorage or Firestore.
 */
export function inspectLegacyLocalStudentConflict(
  studentId: string,
  firestoreStudent: StudentRecord
): LegacyLocalConflictReport | null {
  if (typeof window === 'undefined' || !('localStorage' in window)) {
    return null;
  }

  try {
    const raw = window.localStorage.getItem(LEGACY_STUDENTS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return null;

    const localRecord = parsed.find(
      (item): item is StudentRecord =>
        Boolean(item) &&
        typeof item === 'object' &&
        (item as { id?: unknown }).id === studentId
    );
    if (!localRecord) return null;

    const localStats = countNonStartedTasks(localRecord.days);
    const fsStats = countNonStartedTasks(firestoreStudent.days);
    const localStars =
      typeof localRecord.stars === 'number' ? localRecord.stars : 0;

    // Report conflict only when local browser storage contains non-trivial progress or audio that differs from Firestore
    const differs =
      localStats.hasLocalAudio ||
      (localStats.activeTasks > 0 &&
        localStats.activeTasks !== fsStats.activeTasks) ||
      (localStats.activeTasks > 0 && localStars !== firestoreStudent.stars);

    if (!differs) return null;

    return {
      hasConflict: true,
      localStars,
      firestoreStars: firestoreStudent.stars,
      localCompletedOrPendingCount: localStats.activeTasks,
      firestoreCompletedOrPendingCount: fsStats.activeTasks,
      hasLocalAudioRecordings: localStats.hasLocalAudio,
      message:
        'توجد بيانات أو تسجيلات محلية قديمة مخزنة على هذا المتصفح تختلف عن السجل السحابي في Firestore. يُعرض حاليًا السجل المعتمد من الخادم دون حذف أو استبدال بيانات المتصفح القديمة.',
    };
  } catch {
    return null;
  }
}

export interface StudentFirestoreDeps {
  getDb?: () => Firestore;
  getAuth?: () => Auth;
  doc?: typeof doc;
  collection?: typeof collection;
  query?: typeof query;
  where?: typeof where;
  getDoc?: typeof getDoc;
  getDocs?: typeof getDocs;
  onSnapshot?: typeof onSnapshot;
  updateDoc?: typeof updateDoc;
}

export function createStudentFirestoreService(deps: StudentFirestoreDeps = {}) {
  const resolveDb = deps.getDb ?? getFirebaseDb;
  const resolveAuth = deps.getAuth ?? (deps.getDb ? undefined : getFirebaseAuth);
  const doDoc = deps.doc ?? doc;
  const doCollection = deps.collection ?? collection;
  const doQuery = deps.query ?? query;
  const doWhere = deps.where ?? where;
  const doGetDoc = deps.getDoc ?? getDoc;
  const doGetDocs = deps.getDocs ?? getDocs;
  const doOnSnapshot = deps.onSnapshot ?? onSnapshot;
  const doUpdateDoc = deps.updateDoc ?? updateDoc;

  function resolveVerifiedStudentUid(rawUid: string): string {
    const cleanUid = typeof rawUid === 'string' ? rawUid.trim() : '';
    if (!cleanUid) {
      throw new StudentFirestoreError(
        'INVALID_AUTH_UID',
        'معرّف الهوية غير صالح.'
      );
    }
    if (resolveAuth) {
      const currentUid = resolveAuth().currentUser?.uid?.trim();
      if (!currentUid || currentUid !== cleanUid) {
        throw new StudentFirestoreError(
          'STUDENT_OWNERSHIP_MISMATCH',
          'معرّف الجلسة لا يطابق حساب Firebase Auth النشط حاليًا.'
        );
      }
    }
    return cleanUid;
  }

  function mapFirestoreError(err: unknown): StudentFirestoreError {
    if (err instanceof StudentFirestoreError) return err;
    const code =
      err &&
      typeof err === 'object' &&
      'code' in err &&
      typeof (err as { code: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';

    if (code === 'permission-denied') {
      return new StudentFirestoreError(
        'PERMISSION_DENIED',
        'ليس لديك صلاحية لقراءة أو تعديل هذه البيانات في Firestore.'
      );
    }
    if (code === 'unavailable' || code === 'network-request-failed') {
      return new StudentFirestoreError(
        'NETWORK_ERROR',
        'تعذر الاتصال بقاعدة البيانات السحابية. تحقق من الاتصال ثم أعد المحاولة.'
      );
    }
    return new StudentFirestoreError(
      'FIRESTORE_ERROR',
      'تعذر مزامنة بيانات الطالب من Firestore.'
    );
  }

  return {
    async loadStudentWithSubmissions(
      uid: string,
      studentId: string
    ): Promise<StudentRecord> {
      if (!/^[0-9]{4,8}$/.test(studentId)) {
        throw new StudentFirestoreError('INVALID_STUDENT_ID', 'رقم الطالب غير صالح.');
      }
      const verifiedUid = resolveVerifiedStudentUid(uid);

      const db = resolveDb();
      try {
        const studentRef = doDoc(db, 'students', studentId);
        const submissionsQuery = doQuery(
          doCollection(db, 'submissions'),
          doWhere('studentId', '==', studentId),
          doWhere('authUid', '==', verifiedUid)
        );

        const [studentSnap, submissionsSnap] = await Promise.all([
          doGetDoc(studentRef),
          doGetDocs(submissionsQuery),
        ]);

        if (!studentSnap.exists()) {
          throw new StudentFirestoreError(
            'STUDENT_NOT_FOUND',
            'لم يتم العثور على ملف الطالب في Firestore.'
          );
        }

        const submissionsDocs = submissionsSnap.docs.map((d) => d.data());
        return buildStudentRecordFromFirestore({
          uid: verifiedUid,
          studentId,
          studentData: studentSnap.data(),
          submissionsDocs,
        });
      } catch (err) {
        throw mapFirestoreError(err);
      }
    },

    subscribeToStudentProgress(params: {
      uid: string;
      studentId: string;
      onData: (student: StudentRecord) => void;
      onError: (error: StudentFirestoreError) => void;
    }): Unsubscribe {
      const { uid, studentId, onData, onError } = params;
      if (!/^[0-9]{4,8}$/.test(studentId)) {
        onError(new StudentFirestoreError('INVALID_STUDENT_ID', 'رقم الطالب غير صالح.'));
        return () => undefined;
      }

      let verifiedUid: string;
      try {
        verifiedUid = resolveVerifiedStudentUid(uid);
      } catch (err) {
        onError(mapFirestoreError(err));
        return () => undefined;
      }

      const db = resolveDb();
      let latestStudentData: DocumentData | null = null;
      let latestSubmissionsDocs: DocumentData[] | null = null;
      let disposed = false;

      const emitIfReady = () => {
        if (disposed || !latestStudentData || latestSubmissionsDocs === null) {
          return;
        }
        try {
          const record = buildStudentRecordFromFirestore({
            uid: verifiedUid,
            studentId,
            studentData: latestStudentData,
            submissionsDocs: latestSubmissionsDocs,
          });
          onData(record);
        } catch (err) {
          onError(mapFirestoreError(err));
        }
      };

      const studentRef = doDoc(db, 'students', studentId);
      const submissionsQuery = doQuery(
        doCollection(db, 'submissions'),
        doWhere('studentId', '==', studentId),
        doWhere('authUid', '==', verifiedUid)
      );

      const unsubStudent = doOnSnapshot(
        studentRef,
        (snap) => {
          if (disposed) return;
          if (!snap.exists()) {
            onError(
              new StudentFirestoreError(
                'STUDENT_NOT_FOUND',
                'ملف الطالب غير موجود في قاعدة البيانات.'
              )
            );
            return;
          }
          latestStudentData = snap.data();
          emitIfReady();
        },
        (err) => {
          if (!disposed) onError(mapFirestoreError(err));
        }
      );

      const unsubSubmissions = doOnSnapshot(
        submissionsQuery,
        (snap) => {
          if (disposed) return;
          latestSubmissionsDocs = snap.docs.map((d) => d.data());
          emitIfReady();
        },
        (err) => {
          if (!disposed) onError(mapFirestoreError(err));
        }
      );

      return () => {
        disposed = true;
        unsubStudent();
        unsubSubmissions();
      };
    },

    async updateStudentAvatar(
      studentId: string,
      avatar: AvatarConfig
    ): Promise<AvatarConfig> {
      if (!/^[0-9]{4,8}$/.test(studentId)) {
        throw new StudentFirestoreError('INVALID_STUDENT_ID', 'رقم الطالب غير صالح.');
      }
      const cleanAvatar = sanitizeAvatar(avatar);
      const db = resolveDb();
      try {
        const studentRef = doDoc(db, 'students', studentId);
        // Write ONLY `avatar` (permitted by firestore.rules affectedKeys().hasOnly(['avatar', 'currentDay']))
        await doUpdateDoc(studentRef, { avatar: cleanAvatar });
        return cleanAvatar;
      } catch (err) {
        throw mapFirestoreError(err);
      }
    },

    async updateStudentCurrentDay(
      studentId: string,
      day: number
    ): Promise<number> {
      if (!/^[0-9]{4,8}$/.test(studentId)) {
        throw new StudentFirestoreError('INVALID_STUDENT_ID', 'رقم الطالب غير صالح.');
      }
      if (!Number.isInteger(day) || day < 1 || day > 10) {
        throw new StudentFirestoreError(
          'INVALID_DAY',
          'رقم اليوم يجب أن يكون عددًا صحيحًا بين ١ و١٠.'
        );
      }
      const db = resolveDb();
      try {
        const studentRef = doDoc(db, 'students', studentId);
        // Write ONLY `currentDay` (permitted by firestore.rules affectedKeys().hasOnly(['avatar', 'currentDay']))
        await doUpdateDoc(studentRef, { currentDay: day });
        return day;
      } catch (err) {
        throw mapFirestoreError(err);
      }
    },

    async confirmRecordingMetadataSaved(params: {
      uid: string;
      studentId: string;
      day: number;
      subjectId: 'quran' | 'noor' | 'spelling' | 'english';
      expectedSha256: string;
    }): Promise<CloudRecordingSummary | null> {
      const { uid, studentId, day, subjectId, expectedSha256 } = params;
      if (
        !/^[0-9]{4,8}$/.test(studentId) ||
        !Number.isInteger(day) ||
        day < 1 ||
        day > 10
      ) {
        return null;
      }
      const db = resolveDb();
      try {
        const submissionId = `${studentId}_${day}_${subjectId}`;
        const subRef = doDoc(db, 'submissions', submissionId);
        const snap = await doGetDoc(subRef);
        if (!snap.exists()) return null;
        const data = snap.data();
        if (
          data.studentId !== studentId ||
          data.authUid !== uid ||
          data.day !== day ||
          data.subjectId !== subjectId
        ) {
          return null;
        }
        const summary = mapRecordingMetaSummary(data.recordingMeta);
        if (!summary || summary.sha256 !== expectedSha256) {
          return null;
        }
        return summary;
      } catch (err) {
        throw mapFirestoreError(err);
      }
    },
  };
}

export interface SpellingStudentNotification {
  day: number;
  status: TaskStatus;
  evaluation: SpellingEvaluation;
  reviewedAt: string;
  reviewedBy?: string;
  teacherNote?: string;
  noteUpdatedAt?: string;
  noteUpdatedBy?: string;
  updatedAt?: string;
}

const SPELLING_SEEN_PREFIX = 'wol_spelling_review_seen_v1_';

export function loadSeenSpellingReviewsMap(
  studentId: string
): Record<number, string> {
  if (typeof window === 'undefined' || !('localStorage' in window)) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(`${SPELLING_SEEN_PREFIX}${studentId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<number, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const dayNum = Number(k);
      if (Number.isInteger(dayNum) && dayNum >= 1 && dayNum <= 10 && typeof v === 'string') {
        result[dayNum] = v;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function markSpellingReviewSeen(
  studentId: string,
  day: number,
  reviewedAt: string
): Record<number, string> {
  const existing = loadSeenSpellingReviewsMap(studentId);
  if (!reviewedAt || existing[day] === reviewedAt) {
    return existing;
  }
  const next = { ...existing, [day]: reviewedAt };
  if (typeof window !== 'undefined' && 'localStorage' in window) {
    try {
      window.localStorage.setItem(
        `${SPELLING_SEEN_PREFIX}${studentId}`,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota issues safely
    }
  }
  return next;
}

export function getUnseenSpellingNotifications(
  student: StudentRecord,
  seenByDay: Record<number, string>
): SpellingStudentNotification[] {
  const list: SpellingStudentNotification[] = [];
  for (let d = 1; d <= 10; d++) {
    const task = student.days[d]?.spelling;
    if (!task) continue;
    const evaluation = task.spellingEvaluation;
    if (!evaluation) continue;
    const stamp =
      task.reviewedAt ||
      task.updatedAt ||
      (task.reviewHistory && task.reviewHistory.length > 0
        ? task.reviewHistory[task.reviewHistory.length - 1]?.reviewedAt
        : undefined);
    if (!stamp) continue;
    if (seenByDay[d] === stamp) continue;

    list.push({
      day: d,
      status: task.status,
      evaluation,
      reviewedAt: stamp,
      reviewedBy: task.reviewedBy,
      teacherNote: task.teacherNote,
      noteUpdatedAt: task.noteUpdatedAt,
      noteUpdatedBy: task.noteUpdatedBy,
      updatedAt: task.updatedAt,
    });
  }
  return list.sort((a, b) => b.day - a.day);
}

const NOOR_DAY1_SEEN_PREFIX = 'wol_noor_day1_review_seen_v1_';

export function loadSeenNoorDay1ReviewStamp(studentId: string): string | null {
  if (typeof window === 'undefined' || !('localStorage' in window)) {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(`${NOOR_DAY1_SEEN_PREFIX}${studentId}`);
    return typeof raw === 'string' && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function markNoorDay1ReviewSeen(
  studentId: string,
  reviewedAt: string
): string | null {
  const clean = typeof reviewedAt === 'string' ? reviewedAt.trim() : '';
  if (!clean) return loadSeenNoorDay1ReviewStamp(studentId);
  if (typeof window !== 'undefined' && 'localStorage' in window) {
    try {
      window.localStorage.setItem(`${NOOR_DAY1_SEEN_PREFIX}${studentId}`, clean);
    } catch {
      // Ignore storage quota issues safely
    }
  }
  return clean;
}

export function getUnseenNoorDay1Notification(
  student: StudentRecord,
  seenStamp: string | null
): SpellingStudentNotification | null {
  if (student.classroomId !== 'honey' && student.classroomId !== 'ocean') {
    return null;
  }
  const task = student.days[1]?.noor;
  if (!task || !task.spellingEvaluation) return null;
  const stamp =
    task.reviewedAt ||
    task.updatedAt ||
    (task.reviewHistory && task.reviewHistory.length > 0
      ? task.reviewHistory[task.reviewHistory.length - 1]?.reviewedAt
      : undefined);
  if (!stamp || seenStamp === stamp) return null;

  return {
    day: 1,
    status: task.status,
    evaluation: task.spellingEvaluation,
    reviewedAt: stamp,
    reviewedBy: task.reviewedBy,
    teacherNote: task.teacherNote,
  };
}

export interface NoorStudentNotification {
  day: number;
  status: TaskStatus;
  evaluation?: SpellingEvaluation;
  reviewDecision?: TaskProgress['reviewDecision'];
  reviewedAt: string;
  reviewedBy?: string;
  teacherNote?: string;
  noteUpdatedAt?: string;
  noteUpdatedBy?: string;
  updatedAt?: string;
  isThreeWay: boolean;
}

const NOOR_SEEN_PREFIX = 'wol_noor_review_seen_v1_';

export function getNoorReviewStamp(
  task: TaskProgress | undefined
): string | null {
  if (!task) return null;
  const hasEvaluation = Boolean(task.spellingEvaluation);
  const hasLegacyReview =
    task.reviewDecision === 'approve' ||
    task.reviewDecision === 'return_for_review' ||
    task.status === 'teacher_approved' ||
    task.status === 'needs_practice' ||
    task.status === 're_record_requested';
  if (!hasEvaluation && !hasLegacyReview) return null;

  const stamp =
    task.reviewedAt ||
    task.updatedAt ||
    (task.reviewHistory && task.reviewHistory.length > 0
      ? task.reviewHistory[task.reviewHistory.length - 1]?.reviewedAt
      : undefined);
  return typeof stamp === 'string' && stamp.trim() ? stamp.trim() : null;
}

export function loadSeenNoorReviewsMap(
  studentId: string
): Record<number, string> {
  const result: Record<number, string> = {};
  if (typeof window !== 'undefined' && 'localStorage' in window) {
    try {
      const raw = window.localStorage.getItem(`${NOOR_SEEN_PREFIX}${studentId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            const dayNum = Number(k);
            if (
              Number.isInteger(dayNum) &&
              dayNum >= 1 &&
              dayNum <= 10 &&
              typeof v === 'string' &&
              v.trim()
            ) {
              result[dayNum] = v.trim();
            }
          }
        }
      }
    } catch {
      // Ignore storage parsing errors safely
    }
  }
  if (!result[1]) {
    const legacyDay1 = loadSeenNoorDay1ReviewStamp(studentId);
    if (legacyDay1) {
      result[1] = legacyDay1;
    }
  }
  return result;
}

export function markNoorReviewSeen(
  studentId: string,
  day: number,
  reviewedAt: string
): Record<number, string> {
  const clean = typeof reviewedAt === 'string' ? reviewedAt.trim() : '';
  const existing = loadSeenNoorReviewsMap(studentId);
  if (!clean || !Number.isInteger(day) || day < 1 || day > 10) {
    return existing;
  }
  if (day === 1) {
    markNoorDay1ReviewSeen(studentId, clean);
  }
  if (existing[day] === clean) {
    return existing;
  }
  const next = { ...existing, [day]: clean };
  if (typeof window !== 'undefined' && 'localStorage' in window) {
    try {
      window.localStorage.setItem(
        `${NOOR_SEEN_PREFIX}${studentId}`,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota issues safely
    }
  }
  return next;
}

export function getUnseenNoorNotifications(
  student: StudentRecord,
  seenByDay: Record<number, string>
): NoorStudentNotification[] {
  const list: NoorStudentNotification[] = [];
  for (let d = 1; d <= 10; d++) {
    const task = student.days[d]?.noor;
    const stamp = getNoorReviewStamp(task);
    if (!task || !stamp) continue;
    if (seenByDay[d] === stamp) continue;

    list.push({
      day: d,
      status: task.status,
      evaluation: task.spellingEvaluation,
      reviewDecision: task.reviewDecision,
      reviewedAt: stamp,
      reviewedBy: task.reviewedBy,
      teacherNote: task.teacherNote,
      noteUpdatedAt: task.noteUpdatedAt,
      noteUpdatedBy: task.noteUpdatedBy,
      updatedAt: task.updatedAt,
      isThreeWay: Boolean(task.spellingEvaluation),
    });
  }
  return list.sort((a, b) => b.day - a.day);
}

export interface EnglishKubraStudentNotification {
  day: number;
  status: TaskStatus;
  reviewDecision?: TaskProgress['reviewDecision'];
  reviewedAt: string;
  reviewedBy?: string;
  teacherNote?: string;
  noteUpdatedAt?: string;
  noteUpdatedBy?: string;
  updatedAt?: string;
}

const ENGLISH_KUBRA_SEEN_PREFIX = 'wol_english_kubra_review_seen_v1_';

export function getEnglishKubraReviewStamp(
  task: TaskProgress | undefined
): string | null {
  if (!task) return null;
  const hasReview =
    task.reviewDecision === 'approve' ||
    task.reviewDecision === 'return_for_review' ||
    task.status === 'teacher_approved' ||
    task.status === 'needs_practice' ||
    task.status === 're_record_requested';
  if (!hasReview) return null;

  const stamp =
    task.reviewedAt ||
    task.updatedAt ||
    (task.reviewHistory && task.reviewHistory.length > 0
      ? task.reviewHistory[task.reviewHistory.length - 1]?.reviewedAt
      : undefined);
  return typeof stamp === 'string' && stamp.trim() ? stamp.trim() : null;
}

export function loadSeenEnglishKubraReviewsMap(
  studentId: string
): Record<number, string> {
  const result: Record<number, string> = {};
  if (typeof window !== 'undefined' && 'localStorage' in window) {
    try {
      const raw = window.localStorage.getItem(
        `${ENGLISH_KUBRA_SEEN_PREFIX}${studentId}`
      );
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const [k, v] of Object.entries(parsed)) {
            const dayNum = Number(k);
            if (
              Number.isInteger(dayNum) &&
              dayNum >= 1 &&
              dayNum <= 10 &&
              typeof v === 'string' &&
              v.trim()
            ) {
              result[dayNum] = v.trim();
            }
          }
        }
      }
    } catch {
      // Ignore storage parsing errors safely
    }
  }
  return result;
}

export function markEnglishKubraReviewSeen(
  studentId: string,
  day: number,
  reviewedAt: string
): Record<number, string> {
  const clean = typeof reviewedAt === 'string' ? reviewedAt.trim() : '';
  const existing = loadSeenEnglishKubraReviewsMap(studentId);
  if (!clean || !Number.isInteger(day) || day < 1 || day > 10) {
    return existing;
  }
  if (existing[day] === clean) {
    return existing;
  }
  const next = { ...existing, [day]: clean };
  if (typeof window !== 'undefined' && 'localStorage' in window) {
    try {
      window.localStorage.setItem(
        `${ENGLISH_KUBRA_SEEN_PREFIX}${studentId}`,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage quota issues safely
    }
  }
  return next;
}

export function getUnseenEnglishKubraNotifications(
  student: StudentRecord,
  seenByDay: Record<number, string>
): EnglishKubraStudentNotification[] {
  if (!isEnglishKubraClassroom(student.classroomId)) {
    return [];
  }
  const list: EnglishKubraStudentNotification[] = [];
  for (let d = 1; d <= 10; d++) {
    const task = student.days[d]?.english;
    const stamp = getEnglishKubraReviewStamp(task);
    if (!task || !stamp) continue;
    if (seenByDay[d] === stamp) continue;

    list.push({
      day: d,
      status: task.status,
      reviewDecision: task.reviewDecision,
      reviewedAt: stamp,
      reviewedBy: task.reviewedBy,
      teacherNote: task.teacherNote,
      noteUpdatedAt: task.noteUpdatedAt,
      noteUpdatedBy: task.noteUpdatedBy,
      updatedAt: task.updatedAt,
    });
  }
  return list.sort((a, b) => b.day - a.day);
}

export const studentFirestoreService = createStudentFirestoreService();
