import {
  collection,
  onSnapshot,
  query,
  where,
  type DocumentData,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  ClassroomId,
  SpellingEvaluation,
  SpellingReviewDecision,
  StaffAccount,
  StudentRecord,
  SubjectId,
  TaskProgress,
  TaskStatus,
  TeacherUserSummary,
} from '../types/academy';
import { usesThreeWayEvaluation } from '../data/noorYoungLearnersDay1';
import { isEnglishKubraClassroom } from '../data/englishKubraCurriculum';
import { apiClient, type TaskReviewResponse } from './apiClient';
import { createEmptyDaysMap } from './authSessionService';
import { getFirebaseDb } from './firebaseClient';
import {
  mapSubmissionDocToTaskProgress,
  sanitizeAvatar,
} from './studentFirestoreService';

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

export class StaffFirestoreError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'StaffFirestoreError';
    this.code = code;
  }
}

export interface StaffDashboardDataSnapshot {
  students: StudentRecord[];
  teachers: TeacherUserSummary[];
}

export interface SubmissionReviewHistoryItem {
  id: string;
  studentId: string;
  studentName: string;
  classroomId: ClassroomId;
  day: number;
  subjectId: SubjectId;
  status: TaskStatus;
  awardedTier: number;
  masteryVerified: boolean;
  reviewDecision?:
    | 'approve'
    | 'return_for_review'
    | 'save_note'
    | SpellingReviewDecision;
  spellingEvaluation?: SpellingEvaluation;
  attemptCount?: number;
  reviewedBy?: string;
  reviewedByStaffId?: string;
  reviewedByRole?: 'teacher' | 'supervisor';
  reviewedAt?: string;
  lastSubmittedAt?: string;
  updatedAt?: string;
  teacherNote?: string;
  noteUpdatedAt?: string;
  noteUpdatedBy?: string;
  noteAttemptNumber?: number;
  approvalStatusMeaning?: string;
  submissionRewardNote?: string;
  hasRecording: boolean;
  recordingUploadedAt?: string;
}

export interface SpellingStatsCounts {
  totalStudents: number;
  pendingReviewCount: number;
  masteredCount: number;
  needsPracticeCount: number;
  reRecordRequestedCount: number;
  notStartedCount: number;
}

export interface SpellingDayStats extends SpellingStatsCounts {
  day: number;
  submittedAtLeastOnceCount: number;
  byClassroom: Record<ClassroomId, SpellingStatsCounts>;
}

export interface ClassroomReportSummary {
  classroomId: ClassroomId;
  studentCount: number;
  totalStars: number;
  dayApprovedCount: number;
  dayPendingCount: number;
  dayTotalTasks: number;
  dayCompletionPct: number;
  tenDayApprovedCount: number;
  tenDayTotalTasks: number;
  tenDayCompletionPct: number;
  manualSubmissionStarsCount: number;
  manualApprovalStarsCount: number;
  autoApprovedCount: number;
  subjectApprovedCounts: Record<SubjectId, number>;
  subjectPendingCounts: Record<SubjectId, number>;
}

export interface TeacherPerformanceSummary {
  teacher: TeacherUserSummary;
  assignedStudentCount: number;
  dayApprovedCount: number;
  dayPendingCount: number;
  dayNotStartedCount: number;
  tenDayApprovedCount: number;
  tenDayPendingCount: number;
  tenDayTotalTasks: number;
  tenDayCompletionPct: number;
  reviewedNotesCount: number;
}

function buildStudentBaseFromDoc(
  docId: string,
  raw: DocumentData
): Omit<StudentRecord, 'days'> | null {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : docId;
  const classroomId = raw.classroomId;
  if (
    !/^[0-9]{4,8}$/.test(id) ||
    typeof classroomId !== 'string' ||
    !VALID_CLASSROOMS.has(classroomId as ClassroomId)
  ) {
    return null;
  }

  const stars =
    typeof raw.stars === 'number' && Number.isInteger(raw.stars) && raw.stars >= 0
      ? raw.stars
      : 0;
  const badges = Array.isArray(raw.badges)
    ? raw.badges.filter((b): b is string => typeof b === 'string')
    : [];
  const currentDay =
    typeof raw.currentDay === 'number' &&
    Number.isInteger(raw.currentDay) &&
    raw.currentDay >= 1 &&
    raw.currentDay <= 10
      ? raw.currentDay
      : 1;

  return {
    id,
    authUid: typeof raw.authUid === 'string' ? raw.authUid : undefined,
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : `طالب #${id}`,
    classroomId: classroomId as ClassroomId,
    avatar: sanitizeAvatar(raw.avatar),
    stars,
    badges,
    currentDay,
  };
}

function mapTeacherUserDoc(
  uid: string,
  raw: DocumentData
): TeacherUserSummary | null {
  if (raw.role !== 'teacher') return null;
  const staffId =
    typeof raw.staffId === 'string' && raw.staffId.trim()
      ? raw.staffId.trim()
      : uid;
  const classrooms = Array.isArray(raw.classrooms)
    ? Array.from(
        new Set(
          raw.classrooms.filter(
            (c): c is ClassroomId =>
              typeof c === 'string' && VALID_CLASSROOMS.has(c as ClassroomId)
          )
        )
      )
    : [];
  const subjects = Array.isArray(raw.subjects)
    ? Array.from(
        new Set(
          raw.subjects.filter(
            (s): s is SubjectId =>
              typeof s === 'string' && VALID_SUBJECTS.has(s as SubjectId)
          )
        )
      )
    : [];

  return {
    uid,
    staffId,
    name:
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim()
        : staffId,
    title:
      typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim()
        : 'معلمة معتمدة',
    active: raw.active === true,
    classrooms,
    subjects,
    claimsVersion:
      typeof raw.claimsVersion === 'number' && Number.isInteger(raw.claimsVersion)
        ? raw.claimsVersion
        : undefined,
  };
}

function mergeStudentsAndSubmissions(params: {
  studentDocs: Array<{ id: string; data: DocumentData }>;
  submissionDocs: DocumentData[];
  allowedClassrooms?: ReadonlySet<ClassroomId>;
  allowedSubjects?: ReadonlySet<SubjectId>;
}): StudentRecord[] {
  const { studentDocs, submissionDocs, allowedClassrooms, allowedSubjects } = params;

  const studentMap = new Map<string, StudentRecord>();

  for (const item of studentDocs) {
    const base = buildStudentBaseFromDoc(item.id, item.data);
    if (!base) continue;
    if (allowedClassrooms && !allowedClassrooms.has(base.classroomId)) continue;
    studentMap.set(base.id, {
      ...base,
      days: createEmptyDaysMap(),
    });
  }

  for (const subData of submissionDocs) {
    const studentId =
      typeof subData.studentId === 'string' ? subData.studentId.trim() : '';
    const student = studentMap.get(studentId);
    if (!student) continue;
    if (subData.classroomId !== student.classroomId) continue;

    const parsed = mapSubmissionDocToTaskProgress(subData);
    if (!parsed) continue;
    if (allowedSubjects && !allowedSubjects.has(parsed.subjectId)) continue;

    student.days[parsed.day][parsed.subjectId] = parsed.progress;
  }

  return Array.from(studentMap.values()).sort((a, b) =>
    a.id.localeCompare(b.id, 'en', { numeric: true })
  );
}

export function extractSubmissionReviewHistory(params: {
  students: StudentRecord[];
  allowedSubjects?: ReadonlySet<SubjectId>;
  allowedClassrooms?: ReadonlySet<ClassroomId>;
}): SubmissionReviewHistoryItem[] {
  const { students, allowedSubjects, allowedClassrooms } = params;
  const items: SubmissionReviewHistoryItem[] = [];

  for (const student of students) {
    if (allowedClassrooms && !allowedClassrooms.has(student.classroomId)) {
      continue;
    }
    for (let day = 1; day <= 10; day++) {
      const dayMap = student.days[day];
      if (!dayMap) continue;
      for (const subjectId of ['quran', 'noor', 'english', 'math', 'spelling'] as const) {
        if (allowedSubjects && !allowedSubjects.has(subjectId)) continue;
        const task: TaskProgress | undefined = dayMap[subjectId];
        if (!task) continue;

        const hasMeaningfulActivity =
          task.status !== 'not_started' ||
          Boolean(task.reviewedAt) ||
          Boolean(task.reviewedBy) ||
          Boolean(task.teacherNote) ||
          Boolean(task.recording?.hasRecording);

        if (!hasMeaningfulActivity) continue;

        items.push({
          id: `${student.id}_${day}_${subjectId}`,
          studentId: student.id,
          studentName: student.name,
          classroomId: student.classroomId,
          day,
          subjectId,
          status: task.status,
          awardedTier:
            typeof task.awardedTier === 'number'
              ? task.awardedTier
              : task.status === 'teacher_approved' || task.status === 'auto_approved'
              ? 2
              : task.status === 'pending_review'
              ? 1
              : 0,
          masteryVerified: Boolean(task.masteryVerified),
          reviewDecision: task.reviewDecision,
          spellingEvaluation: task.spellingEvaluation,
          attemptCount: task.attempts?.length ?? task.lastAttemptNumber,
          reviewedBy: task.reviewedBy,
          reviewedByStaffId: task.reviewedByStaffId,
          reviewedByRole: task.reviewedByRole,
          reviewedAt: task.reviewedAt,
          lastSubmittedAt: task.lastSubmittedAt,
          updatedAt: task.updatedAt,
          teacherNote: task.teacherNote,
          noteUpdatedAt: task.noteUpdatedAt,
          noteUpdatedBy: task.noteUpdatedBy,
          noteAttemptNumber: task.noteAttemptNumber,
          approvalStatusMeaning: task.approvalStatusMeaning,
          submissionRewardNote: task.submissionRewardNote,
          hasRecording: Boolean(task.recording?.hasRecording),
          recordingUploadedAt: task.recording?.uploadedAt,
        });
      }
    }
  }

  return items.sort((a, b) => {
    const tA = Date.parse(a.reviewedAt || a.updatedAt || a.lastSubmittedAt || '') || 0;
    const tB = Date.parse(b.reviewedAt || b.updatedAt || b.lastSubmittedAt || '') || 0;
    if (tB !== tA) return tB - tA;
    if (b.day !== a.day) return b.day - a.day;
    return a.studentId.localeCompare(b.studentId, 'en', { numeric: true });
  });
}

export function computeClassroomReportSummary(
  classroomId: ClassroomId,
  students: StudentRecord[],
  selectedDay: number
): ClassroomReportSummary {
  const classStudents = students.filter((s) => s.classroomId === classroomId);
  const subjectApprovedCounts: Record<SubjectId, number> = {
    english: 0,
    noor: 0,
    quran: 0,
    math: 0,
    spelling: 0,
  };
  const subjectPendingCounts: Record<SubjectId, number> = {
    english: 0,
    noor: 0,
    quran: 0,
    math: 0,
    spelling: 0,
  };

  let totalStars = 0;
  let dayApprovedCount = 0;
  let dayPendingCount = 0;
  let tenDayApprovedCount = 0;
  let manualSubmissionStarsCount = 0;
  let manualApprovalStarsCount = 0;
  let autoApprovedCount = 0;

  for (const s of classStudents) {
    totalStars += s.stars;
    const dayTasks = s.days[selectedDay];
    if (dayTasks) {
      for (const subj of ['english', 'noor', 'quran', 'math', 'spelling'] as const) {
        const st = dayTasks[subj]?.status ?? 'not_started';
        if (st === 'auto_approved' || st === 'teacher_approved') {
          if (subj !== 'spelling') {
            dayApprovedCount++;
          }
          subjectApprovedCounts[subj]++;
        } else if (st === 'pending_review') {
          if (subj !== 'spelling') {
            dayPendingCount++;
          }
          subjectPendingCounts[subj]++;
        }
      }
    }

    for (let d = 1; d <= 10; d++) {
      const dm = s.days[d];
      if (!dm) continue;
      for (const subj of ['english', 'noor', 'quran', 'math', 'spelling'] as const) {
        const task = dm[subj];
        if (!task) continue;
        if (
          subj !== 'spelling' &&
          (task.status === 'auto_approved' || task.status === 'teacher_approved')
        ) {
          tenDayApprovedCount++;
        }
        const isEnglishKubra =
          subj === 'english' && isEnglishKubraClassroom(classroomId);
        if ((subj === 'english' && !isEnglishKubra) || subj === 'math') {
          if (task.status === 'auto_approved' || task.status === 'teacher_approved') {
            autoApprovedCount++;
          }
        } else if (subj === 'noor' || subj === 'quran' || isEnglishKubra) {
          const tier =
            typeof task.awardedTier === 'number'
              ? task.awardedTier
              : task.status === 'teacher_approved'
              ? 2
              : task.status === 'pending_review'
              ? 1
              : 0;
          if (tier >= 1) manualSubmissionStarsCount++;
          if (tier >= 2) manualApprovalStarsCount++;
        }
      }
    }
  }

  const dayTotalTasks = classStudents.length * 4;
  const tenDayTotalTasks = classStudents.length * 40;

  return {
    classroomId,
    studentCount: classStudents.length,
    totalStars,
    dayApprovedCount,
    dayPendingCount,
    dayTotalTasks,
    dayCompletionPct:
      dayTotalTasks > 0 ? Math.round((dayApprovedCount / dayTotalTasks) * 100) : 0,
    tenDayApprovedCount,
    tenDayTotalTasks,
    tenDayCompletionPct:
      tenDayTotalTasks > 0
        ? Math.round((tenDayApprovedCount / tenDayTotalTasks) * 100)
        : 0,
    manualSubmissionStarsCount,
    manualApprovalStarsCount,
    autoApprovedCount,
    subjectApprovedCounts,
    subjectPendingCounts,
  };
}

export function computeTeacherPerformanceSummary(
  teacher: TeacherUserSummary,
  allStudents: StudentRecord[],
  selectedDay: number
): TeacherPerformanceSummary {
  const scopedStudents = allStudents.filter((s) =>
    teacher.classrooms.includes(s.classroomId)
  );
  let dayApprovedCount = 0;
  let dayPendingCount = 0;
  let dayNotStartedCount = 0;
  let tenDayApprovedCount = 0;
  let tenDayPendingCount = 0;
  let reviewedNotesCount = 0;

  for (const s of scopedStudents) {
    const dmSelected = s.days[selectedDay];
    if (dmSelected) {
      for (const subj of teacher.subjects) {
        const st = dmSelected[subj]?.status ?? 'not_started';
        if (st === 'teacher_approved' || st === 'auto_approved') dayApprovedCount++;
        else if (st === 'pending_review') dayPendingCount++;
        else dayNotStartedCount++;
      }
    }
    for (let d = 1; d <= 10; d++) {
      const dm = s.days[d];
      if (!dm) continue;
      for (const subj of teacher.subjects) {
        const task = dm[subj];
        if (!task) continue;
        if (task.status === 'teacher_approved' || task.status === 'auto_approved') {
          tenDayApprovedCount++;
        } else if (task.status === 'pending_review') {
          tenDayPendingCount++;
        }
        if (task.teacherNote && task.teacherNote.trim()) {
          reviewedNotesCount++;
        }
      }
    }
  }

  const tenDayTotalTasks = scopedStudents.length * teacher.subjects.length * 10;

  return {
    teacher,
    assignedStudentCount: scopedStudents.length,
    dayApprovedCount,
    dayPendingCount,
    dayNotStartedCount,
    tenDayApprovedCount,
    tenDayPendingCount,
    tenDayTotalTasks,
    tenDayCompletionPct:
      tenDayTotalTasks > 0
        ? Math.round((tenDayApprovedCount / tenDayTotalTasks) * 100)
        : 0,
    reviewedNotesCount,
  };
}

function createEmptySpellingBucket(): SpellingStatsCounts {
  return {
    totalStudents: 0,
    pendingReviewCount: 0,
    masteredCount: 0,
    needsPracticeCount: 0,
    reRecordRequestedCount: 0,
    notStartedCount: 0,
  };
}

function classifyStudentSpellingDay(
  task: TaskProgress | undefined
): 'pending_review' | 'mastered' | 'needs_practice' | 're_record' | 'not_started' {
  if (!task) return 'not_started';
  if (task.status === 'pending_review') return 'pending_review';
  if (task.status === 'teacher_approved') return 'mastered';
  if (task.status === 'needs_practice') return 'needs_practice';
  if (task.status === 're_record_requested') return 're_record';
  if (task.spellingEvaluation === 'mastered') return 'mastered';
  if (task.spellingEvaluation === 'needs_practice') return 'needs_practice';
  if (task.spellingEvaluation === 're_record') return 're_record';
  return 'not_started';
}

export function computeSpellingDayStats(
  students: StudentRecord[],
  day: number
): SpellingDayStats {
  const safeDay =
    Number.isInteger(day) && day >= 1 && day <= 10 ? day : 1;

  const byClassroom: Record<ClassroomId, SpellingStatsCounts> = {
    honey: createEmptySpellingBucket(),
    ocean: createEmptySpellingBucket(),
    fun: createEmptySpellingBucket(),
    train: createEmptySpellingBucket(),
  };

  let pendingReviewCount = 0;
  let masteredCount = 0;
  let needsPracticeCount = 0;
  let reRecordRequestedCount = 0;
  let notStartedCount = 0;

  for (const student of students) {
    const bucket = byClassroom[student.classroomId];
    if (bucket) {
      bucket.totalStudents++;
    }
    const category = classifyStudentSpellingDay(student.days[safeDay]?.spelling);
    switch (category) {
      case 'pending_review':
        pendingReviewCount++;
        if (bucket) bucket.pendingReviewCount++;
        break;
      case 'mastered':
        masteredCount++;
        if (bucket) bucket.masteredCount++;
        break;
      case 'needs_practice':
        needsPracticeCount++;
        if (bucket) bucket.needsPracticeCount++;
        break;
      case 're_record':
        reRecordRequestedCount++;
        if (bucket) bucket.reRecordRequestedCount++;
        break;
      default:
        notStartedCount++;
        if (bucket) bucket.notStartedCount++;
        break;
    }
  }

  const totalStudents = students.length;
  const submittedAtLeastOnceCount = totalStudents - notStartedCount;

  return {
    day: safeDay,
    totalStudents,
    pendingReviewCount,
    masteredCount,
    needsPracticeCount,
    reRecordRequestedCount,
    notStartedCount,
    submittedAtLeastOnceCount,
    byClassroom,
  };
}

export function computeAllSpellingDaysStats(
  students: StudentRecord[]
): SpellingDayStats[] {
  const days: SpellingDayStats[] = [];
  for (let d = 1; d <= 10; d++) {
    days.push(computeSpellingDayStats(students, d));
  }
  return days;
}

export interface StaffFirestoreDeps {
  getDb?: () => Firestore;
  collection?: typeof collection;
  query?: typeof query;
  where?: typeof where;
  onSnapshot?: typeof onSnapshot;
  reviewStudentTask?: typeof apiClient.reviewStudentTask;
}

export function createStaffFirestoreService(deps: StaffFirestoreDeps = {}) {
  const resolveDb = deps.getDb ?? getFirebaseDb;
  const doCollection = deps.collection ?? collection;
  const doQuery = deps.query ?? query;
  const doWhere = deps.where ?? where;
  const doOnSnapshot = deps.onSnapshot ?? onSnapshot;
  const doReviewStudentTask =
    deps.reviewStudentTask ??
    ((payload: Parameters<typeof apiClient.reviewStudentTask>[0]) =>
      apiClient.reviewStudentTask(payload));

  function mapFirestoreError(err: unknown): StaffFirestoreError {
    if (err instanceof StaffFirestoreError) return err;
    const code =
      err &&
      typeof err === 'object' &&
      'code' in err &&
      typeof (err as { code: unknown }).code === 'string'
        ? (err as { code: string }).code
        : '';

    if (code === 'permission-denied') {
      return new StaffFirestoreError(
        'PERMISSION_DENIED',
        'ليس لديك صلاحية لقراءة هذه البيانات في Firestore أو انتهت صلاحية الجلسة.'
      );
    }
    if (code === 'unavailable' || code === 'network-request-failed') {
      return new StaffFirestoreError(
        'NETWORK_ERROR',
        'تعذر الاتصال بقاعدة البيانات السحابية. تحقق من الاتصال بالإنترنت.'
      );
    }
    return new StaffFirestoreError(
      'FIRESTORE_ERROR',
      'تعذر مزامنة بيانات لوحة المتابعة من Firestore.'
    );
  }

  return {
    subscribeToTeacherDashboard(params: {
      staff: StaffAccount;
      onData: (snapshot: StaffDashboardDataSnapshot) => void;
      onError: (err: StaffFirestoreError) => void;
    }): Unsubscribe {
      const { staff, onData, onError } = params;
      if (staff.role !== 'teacher') {
        onError(
          new StaffFirestoreError('INVALID_ROLE', 'الحساب ليس حساب معلمة.')
        );
        return () => undefined;
      }

      const allowedClassrooms = Array.from(
        new Set(
          staff.classrooms.filter((c): c is ClassroomId =>
            VALID_CLASSROOMS.has(c)
          )
        )
      );
      const allowedSubjects = Array.from(
        new Set(
          staff.subjects.filter((s): s is SubjectId => VALID_SUBJECTS.has(s))
        )
      );

      if (allowedClassrooms.length === 0 || allowedSubjects.length === 0) {
        onError(
          new StaffFirestoreError(
            'TEACHER_SCOPE_EMPTY',
            'لا توجد فصول أو مواد مسندة لهذا الحساب.'
          )
        );
        return () => undefined;
      }

      const db = resolveDb();
      const allowedClassroomSet = new Set<ClassroomId>(allowedClassrooms);
      const allowedSubjectSet = new Set<SubjectId>(allowedSubjects);

      const studentsByClassroom = new Map<
        ClassroomId,
        Array<{ id: string; data: DocumentData }>
      >();
      const submissionsByScopeKey = new Map<string, DocumentData[]>();
      const requiredSubKeys: string[] = [];
      for (const cid of allowedClassrooms) {
        for (const sid of allowedSubjects) {
          requiredSubKeys.push(`${cid}::${sid}`);
        }
      }

      let disposed = false;
      const unsubs: Unsubscribe[] = [];

      const emitIfReady = () => {
        if (disposed) return;
        if (studentsByClassroom.size < allowedClassrooms.length) return;
        if (submissionsByScopeKey.size < requiredSubKeys.length) return;

        const allStudentDocs: Array<{ id: string; data: DocumentData }> = [];
        for (const cid of allowedClassrooms) {
          const list = studentsByClassroom.get(cid);
          if (list) allStudentDocs.push(...list);
        }

        const allSubmissionDocs: DocumentData[] = [];
        for (const key of requiredSubKeys) {
          const list = submissionsByScopeKey.get(key);
          if (list) allSubmissionDocs.push(...list);
        }

        const students = mergeStudentsAndSubmissions({
          studentDocs: allStudentDocs,
          submissionDocs: allSubmissionDocs,
          allowedClassrooms: allowedClassroomSet,
          allowedSubjects: allowedSubjectSet,
        });

        onData({
          students,
          teachers: [],
        });
      };

      // Strictly scoped per-classroom queries matching firestore.rules teacherCanAccessClassroom
      for (const cid of allowedClassrooms) {
        const qStudents = doQuery(
          doCollection(db, 'students'),
          doWhere('classroomId', '==', cid)
        );
        const unsub = doOnSnapshot(
          qStudents,
          (snap) => {
            if (disposed) return;
            studentsByClassroom.set(
              cid,
              snap.docs.map((d) => ({ id: d.id, data: d.data() }))
            );
            emitIfReady();
          },
          (err) => {
            if (!disposed) onError(mapFirestoreError(err));
          }
        );
        unsubs.push(unsub);
      }

      // Strictly scoped per-(classroom, subject) queries matching firestore.rules teacherCanAccessSubmission
      for (const cid of allowedClassrooms) {
        for (const sid of allowedSubjects) {
          const key = `${cid}::${sid}`;
          const qSubs = doQuery(
            doCollection(db, 'submissions'),
            doWhere('classroomId', '==', cid),
            doWhere('subjectId', '==', sid)
          );
          const unsub = doOnSnapshot(
            qSubs,
            (snap) => {
              if (disposed) return;
              submissionsByScopeKey.set(
                key,
                snap.docs.map((d) => d.data())
              );
              emitIfReady();
            },
            (err) => {
              if (!disposed) onError(mapFirestoreError(err));
            }
          );
          unsubs.push(unsub);
        }
      }

      return () => {
        disposed = true;
        unsubs.forEach((u) => u());
      };
    },

    subscribeToSupervisorDashboard(params: {
      staff: StaffAccount;
      onData: (snapshot: StaffDashboardDataSnapshot) => void;
      onError: (err: StaffFirestoreError) => void;
    }): Unsubscribe {
      const { staff, onData, onError } = params;
      if (staff.role !== 'supervisor') {
        onError(
          new StaffFirestoreError(
            'INVALID_ROLE',
            'هذه اللوحة مخصصة للمشرفة العامة فقط.'
          )
        );
        return () => undefined;
      }

      const db = resolveDb();
      let latestStudentDocs: Array<{ id: string; data: DocumentData }> | null =
        null;
      let latestSubmissionDocs: DocumentData[] | null = null;
      let latestTeachers: TeacherUserSummary[] | null = null;
      let disposed = false;

      const emitIfReady = () => {
        if (
          disposed ||
          latestStudentDocs === null ||
          latestSubmissionDocs === null ||
          latestTeachers === null
        ) {
          return;
        }
        const students = mergeStudentsAndSubmissions({
          studentDocs: latestStudentDocs,
          submissionDocs: latestSubmissionDocs,
        });
        onData({
          students,
          teachers: latestTeachers,
        });
      };

      const unsubStudents = doOnSnapshot(
        doCollection(db, 'students'),
        (snap) => {
          if (disposed) return;
          latestStudentDocs = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
          emitIfReady();
        },
        (err) => {
          if (!disposed) onError(mapFirestoreError(err));
        }
      );

      const unsubSubmissions = doOnSnapshot(
        doCollection(db, 'submissions'),
        (snap) => {
          if (disposed) return;
          latestSubmissionDocs = snap.docs.map((d) => d.data());
          emitIfReady();
        },
        (err) => {
          if (!disposed) onError(mapFirestoreError(err));
        }
      );

      const qTeachers = doQuery(
        doCollection(db, 'users'),
        doWhere('role', '==', 'teacher')
      );
      const unsubTeachers = doOnSnapshot(
        qTeachers,
        (snap) => {
          if (disposed) return;
          const mapped: TeacherUserSummary[] = [];
          for (const d of snap.docs) {
            const parsed = mapTeacherUserDoc(d.id, d.data());
            if (parsed) mapped.push(parsed);
          }
          mapped.sort((a, b) => a.name.localeCompare(b.name, 'ar'));
          latestTeachers = mapped;
          emitIfReady();
        },
        (err) => {
          if (!disposed) onError(mapFirestoreError(err));
        }
      );

      return () => {
        disposed = true;
        unsubStudents();
        unsubSubmissions();
        unsubTeachers();
      };
    },

    async reviewTask(params: {
      actor: StaffAccount;
      student: StudentRecord;
      day: number;
      subjectId: SubjectId;
      decision:
        | 'approve'
        | 'return_for_review'
        | 'save_note'
        | SpellingReviewDecision;
      teacherNote?: string;
      attemptNumber?: number;
    }): Promise<TaskReviewResponse> {
      const {
        actor,
        student,
        day,
        subjectId,
        decision,
        teacherNote,
        attemptNumber,
      } = params;

      if (actor.role !== 'teacher' && actor.role !== 'supervisor') {
        throw new StaffFirestoreError(
          'FORBIDDEN_ROLE',
          'المراجعة متاحة للمعلمات والمشرفة العامة فقط.'
        );
      }

      const isEnglishKubraTarget =
        subjectId === 'english' && isEnglishKubraClassroom(student.classroomId);
      const isAutoGradedEnglishNoteTarget =
        subjectId === 'english' &&
        !isEnglishKubraTarget &&
        decision === 'save_note';
      if (
        subjectId !== 'quran' &&
        subjectId !== 'noor' &&
        subjectId !== 'spelling' &&
        !isEnglishKubraTarget &&
        !isAutoGradedEnglishNoteTarget
      ) {
        throw new StaffFirestoreError(
          'AUTO_GRADED_SUBJECT',
          'مادتا الإنجليزية (العسل والمحيط) والحساب تُصححان تلقائيًا عبر الخادم ولا تقبلان المراجعة أو الاعتماد اليدوي.'
        );
      }

      if (actor.role === 'teacher') {
        if (!actor.classrooms.includes(student.classroomId)) {
          throw new StaffFirestoreError(
            'FORBIDDEN_CLASSROOM',
            'غير مصرح: هذا الفصل غير مسند إلى المعلمة.'
          );
        }
        if (!actor.subjects.includes(subjectId)) {
          throw new StaffFirestoreError(
            'FORBIDDEN_SUBJECT',
            'غير مصرح: هذه المادة غير مسندة إلى المعلمة.'
          );
        }
      }

      if (!Number.isInteger(day) || day < 1 || day > 10) {
        throw new StaffFirestoreError(
          'INVALID_DAY',
          'رقم اليوم يجب أن يكون بين ١ و١٠.'
        );
      }

      const task = student.days[day]?.[subjectId];
      if (!task || task.status === 'not_started') {
        throw new StaffFirestoreError(
          'TASK_NOT_SUBMITTED',
          'لم يرسل الطالب هذا الواجب بعد، لا يمكن مراجعته أو إضافة ملاحظة قبل التسليم.'
        );
      }

      const cleanedNote = (teacherNote ?? '')
        .replace(/[\x00-\x1F\x7F]/g, ' ')
        .trim();
      if (cleanedNote.length > 300) {
        throw new StaffFirestoreError(
          'NOTE_TOO_LONG',
          'الملاحظة الكتابية يجب ألا تتجاوز ٣٠٠ حرف.'
        );
      }

      if (decision === 'save_note') {
        if (!cleanedNote) {
          throw new StaffFirestoreError(
            'INVALID_DECISION',
            'يرجى كتابة ملاحظة المعلمة قبل الحفظ.'
          );
        }
        return await doReviewStudentTask({
          studentId: student.id,
          day,
          subjectId: subjectId as 'quran' | 'noor' | 'spelling' | 'english',
          decision: 'save_note',
          teacherNote: cleanedNote,
          ...(typeof attemptNumber === 'number' ? { attemptNumber } : {}),
        });
      }

      if (usesThreeWayEvaluation(subjectId, student.classroomId, day)) {
        if (
          decision !== 'mastered' &&
          decision !== 'needs_practice' &&
          decision !== 're_record'
        ) {
          throw new StaffFirestoreError(
            'INVALID_DECISION',
            subjectId === 'spelling'
              ? 'قرار التقييم لمادة التهجي يجب أن يكون: متقن، يحتاج تدريبًا، أو إعادة التسجيل.'
              : 'قرار التقييم المسموح لليوم الأول في نور البيان للصغرى هو: متقن، يحتاج تدريبًا، أو إعادة التسجيل.'
          );
        }
        return await doReviewStudentTask({
          studentId: student.id,
          day,
          subjectId: subjectId === 'spelling' ? 'spelling' : 'noor',
          decision,
          teacherNote: cleanedNote || undefined,
        });
      }

      if (
        subjectId === 'spelling' ||
        (decision !== 'approve' && decision !== 'return_for_review')
      ) {
        throw new StaffFirestoreError(
          'INVALID_DECISION',
          'قرار المراجعة المسموح هو الاعتماد أو الإعادة للمراجعة فقط.'
        );
      }

      return await doReviewStudentTask({
        studentId: student.id,
        day,
        subjectId,
        decision,
        teacherNote: cleanedNote || undefined,
      });
    },
  };
}

export const staffFirestoreService = createStaffFirestoreService();
