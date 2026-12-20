import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  EyeOff,
  FileText,
  Headphones,
  History,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Unlock,
  UserCheck,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import {
  CLASSROOMS,
  CLASSROOM_LIST,
  STAFF_ACCOUNTS,
  SUBJECTS,
  SUBJECT_LIST,
  getStatusLabel,
  toArabicDigits,
} from '../data/academyData';
import { usesThreeWayEvaluation } from '../data/noorYoungLearnersDay1';
import { isEnglishKubraClassroom } from '../data/englishKubraCurriculum';
import {
  apiClient,
  type CreateStudentRequest,
  type CreateStudentResponse,
  type SyncTeacherClaimsResponse,
  type UpdateStudentProfileRequest,
  type UpdateStudentProfileResponse,
} from '../services/apiClient';
import {
  type CloudPlaybackState,
  formatRecordingSizeMb,
  recordingService,
  type RecordingSubjectId,
} from '../services/recordingService';
import {
  computeClassroomReportSummary,
  computeSpellingDayStats,
  computeTeacherPerformanceSummary,
  extractSubmissionReviewHistory,
} from '../services/staffFirestoreService';
import {
  academySettingsService,
  DEFAULT_ACADEMY_ACCESS_SETTINGS,
  type AcademyAccessSettings,
} from '../services/academySettingsService';
import {
  ClassroomId,
  Gender,
  SpellingReviewDecision,
  StaffAccount,
  StaffSessionReviewEvent,
  StudentRecord,
  SubjectId,
  TaskStatus,
  TeacherUserSummary,
} from '../types/academy';
import { StudentDetailModal } from './StudentDetailModal';
import { getSpellingEvaluationLabel } from './SpellingLessonView';
import {
  StudentProfileCorrectionModal,
  isSupervisorProfileCorrectionAuthorized,
} from './StudentProfileCorrectionModal';
import {
  VoiceTestingDrawer,
  isSupervisorVoiceTestingAuthorized,
} from './VoiceTestingDrawer';

interface SupervisorDashboardProps {
  supervisor: StaffAccount;
  students: StudentRecord[];
  teachers: TeacherUserSummary[];
  syncReady: boolean;
  syncError?: string | null;
  sessionReviewEvents: StaffSessionReviewEvent[];
  onReviewTask: (
    student: StudentRecord,
    day: number,
    subjectId: SubjectId,
    decision:
      | 'approve'
      | 'return_for_review'
      | 'save_note'
      | SpellingReviewDecision,
    note?: string,
    attemptNumber?: number
  ) => Promise<void>;
  academySettings?: AcademyAccessSettings;
  onCreateStudent?: (
    payload: CreateStudentRequest
  ) => Promise<CreateStudentResponse>;
  onUpdateStudentProfile?: (
    payload: UpdateStudentProfileRequest
  ) => Promise<UpdateStudentProfileResponse>;
  onSyncTeacherClaims?: (staffId: string) => Promise<SyncTeacherClaimsResponse>;
  onLogout: () => void;
}

const SUPERVISOR_NOTE_PRESETS = [
  'أحسنتِ يا بطلة',
  'عمل رائع',
  'حاولي مرة أخرى، أنتِ قادرة',
] as const;

function getSupervisorDecisionLabel(
  decision:
    | 'approve'
    | 'return_for_review'
    | 'save_note'
    | SpellingReviewDecision
): string {
  switch (decision) {
    case 'approve':
      return 'اعتماد';
    case 'return_for_review':
      return 'إعادة للمراجعة';
    case 'save_note':
      return 'حفظ ملاحظة';
    case 'mastered':
      return 'متقن';
    case 'needs_practice':
      return 'يحتاج تدريبًا';
    case 're_record':
      return 'إعادة التسجيل';
  }
}

function escapeCsvCell(raw: string | number): string {
  const str = String(raw ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

function formatShortTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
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

const ALL_SUBJECT_IDS: SubjectId[] = ['english', 'noor', 'quran', 'math', 'spelling'];

const CLASSROOM_ID_PREFIX: Record<ClassroomId, number> = {
  honey: 1000,
  ocean: 2000,
  fun: 3000,
  train: 4000,
};

function normalizeAsciiDigits(raw: string): string {
  return raw
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^0-9]/g, '');
}

function suggestNextStudentId(
  classroomId: ClassroomId,
  students: StudentRecord[]
): string {
  const existingIds = new Set(students.map((s) => s.id));
  const base = CLASSROOM_ID_PREFIX[classroomId];
  let maxInClass = base;
  for (const s of students) {
    if (s.classroomId === classroomId && /^[0-9]{4,8}$/.test(s.id)) {
      const parsed = Number(s.id);
      if (parsed >= base && parsed < base + 900 && parsed > maxInClass) {
        maxInClass = parsed;
      }
    }
  }
  let candidate = maxInClass + 1;
  while (existingIds.has(String(candidate))) {
    candidate += 1;
  }
  return String(candidate);
}

interface OneTimeStudentCredentials {
  name: string;
  studentId: string;
  classroomId: ClassroomId;
  gender: Gender;
  oneTimePin: string;
}

export const SupervisorDashboard: React.FC<SupervisorDashboardProps> = ({
  supervisor,
  students,
  teachers,
  syncReady,
  syncError,
  sessionReviewEvents,
  academySettings = DEFAULT_ACADEMY_ACCESS_SETTINGS,
  onReviewTask,
  onCreateStudent = (payload) => apiClient.createStudentBySupervisor(payload),
  onUpdateStudentProfile = (payload) =>
    apiClient.updateStudentProfileBySupervisor(payload),
  onSyncTeacherClaims = (staffId) => apiClient.syncTeacherClaims({ staffId }),
  onLogout,
}) => {
  const [selectedDay, setSelectedDay] = useState(1);
  const [spellingStatsDay, setSpellingStatsDay] = useState(1);
  const [classroomFilter, setClassroomFilter] = useState<ClassroomId | 'all'>(
    'all'
  );
  const [subjectFilter, setSubjectFilter] = useState<SubjectId>('quran');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<
    'students' | 'spelling' | 'teachers' | 'reports' | 'audit'
  >('students');

  // Central Academy Days State (Phase 3A: All 4 Classrooms & All 5 Subjects)
  const [academyOpenedDays, setAcademyOpenedDays] = useState<number[]>(
    academySettings?.openedDays ?? []
  );
  const [academyUpdatedAt, setAcademyUpdatedAt] = useState<string | null>(
    academySettings?.updatedAt ?? null
  );
  const [academyUpdatedByName, setAcademyUpdatedByName] = useState<string | null>(
    academySettings?.updatedByName ?? null
  );
  const [academyActionDay, setAcademyActionDay] = useState<number | null>(null);
  const [academyActionType, setAcademyActionType] = useState<'open' | 'close' | null>(
    null
  );
  const [pendingConfirmAction, setPendingConfirmAction] = useState<{
    action: 'open' | 'close';
    day: number;
  } | null>(null);
  const [academyActionError, setAcademyActionError] = useState<string | null>(
    null
  );
  const [academyActionSuccess, setAcademyActionSuccess] = useState<string | null>(
    null
  );
  const [auditClassroomFilter, setAuditClassroomFilter] = useState<
    ClassroomId | 'all'
  >('all');
  const [auditSubjectFilter, setAuditSubjectFilter] = useState<
    SubjectId | 'all'
  >('all');
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [submittingKey, setSubmittingKey] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);
  const [rowFeedbackMap, setRowFeedbackMap] = useState<
    Record<string, { type: 'success' | 'error'; message: string }>
  >({});
  const [detailStudentId, setDetailStudentId] = useState<string | null>(null);
  const [playbackState, setPlaybackState] = useState<CloudPlaybackState>(() =>
    recordingService.getPlaybackState()
  );
  const [showAddStudentPanel, setShowAddStudentPanel] = useState(false);
  const [showProfileCorrectionModal, setShowProfileCorrectionModal] =
    useState(false);
  const canCorrectStudentProfile =
    isSupervisorProfileCorrectionAuthorized(supervisor);
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentId, setNewStudentId] = useState('');
  const [newClassroomId, setNewClassroomId] = useState<ClassroomId>('honey');
  const [newGender, setNewGender] = useState<Gender>('girl');
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] =
    useState<OneTimeStudentCredentials | null>(null);
  const [copiedCredentials, setCopiedCredentials] = useState(false);
  const [showVoiceDrawer, setShowVoiceDrawer] = useState(false);

  const canAccessVoiceTesting = isSupervisorVoiceTestingAuthorized(supervisor);

  const handleOpenVoiceDrawer = () => {
    if (!isSupervisorVoiceTestingAuthorized(supervisor)) {
      return;
    }
    setShowVoiceDrawer(true);
  };

  useEffect(() => {
    const unsubscribe = recordingService.subscribePlaybackState((next) => {
      setPlaybackState(next);
    });
    return () => {
      unsubscribe();
      recordingService.stopPlayback();
    };
  }, []);

  useEffect(() => {
    let active = true;
    const unsub = academySettingsService.subscribeToAcademyAccessSettings({
      onData: (settings) => {
        if (!active) return;
        setAcademyOpenedDays(settings.openedDays);
        setAcademyUpdatedAt(settings.updatedAt);
        setAcademyUpdatedByName(settings.updatedByName);
      },
      onError: () => {
        // Fallback silently
      },
    });

    (async () => {
      try {
        const res = await apiClient.getAcademyDays();
        if (active && res && res.success) {
          setAcademyOpenedDays(res.openedDays);
          setAcademyUpdatedAt(res.updatedAt);
          setAcademyUpdatedByName(res.updatedByName);
        }
      } catch {
        // Fallback gracefully
      }
    })();

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const handleConfirmOpenAcademyDay = async (dayToOpen: number) => {
    if (academyActionDay !== null) return;
    setAcademyActionError(null);
    setAcademyActionSuccess(null);
    setAcademyActionDay(dayToOpen);
    setAcademyActionType('open');
    try {
      const res = await apiClient.openAcademyDay({ day: dayToOpen });
      setAcademyOpenedDays(res.openedDays);
      setAcademyUpdatedAt(res.updatedAt);
      setAcademyUpdatedByName(res.updatedByName);
      setPendingConfirmAction(null);
      const msg = `تم فتح اليوم ${toArabicDigits(dayToOpen)} (وتراكميًا الأيام السابقة له) بنجاح لجميع المواد والفصول الأربعة.`;
      setAcademyActionSuccess(msg);
      setActionFeedback({ type: 'success', message: msg });
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر فتح اليوم في الأكاديمية. يرجى إعادة المحاولة.';
      setAcademyActionError(msg);
      setActionFeedback({ type: 'error', message: msg });
    } finally {
      setAcademyActionDay(null);
      setAcademyActionType(null);
    }
  };

  const handleConfirmCloseAcademyDay = async (dayToClose: number) => {
    if (academyActionDay !== null) return;
    setAcademyActionError(null);
    setAcademyActionSuccess(null);
    setAcademyActionDay(dayToClose);
    setAcademyActionType('close');
    try {
      const res = await apiClient.closeAcademyDay({ day: dayToClose });
      setAcademyOpenedDays(res.openedDays);
      setAcademyUpdatedAt(res.updatedAt);
      setAcademyUpdatedByName(res.updatedByName);
      setPendingConfirmAction(null);
      const msg = `تم إغلاق اليوم ${toArabicDigits(dayToClose)} فقط بنجاح، مع بقاء سائر الأيام كما هي.`;
      setAcademyActionSuccess(msg);
      setActionFeedback({ type: 'success', message: msg });
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر إغلاق اليوم في الأكاديمية. يرجى إعادة المحاولة.';
      setAcademyActionError(msg);
      setActionFeedback({ type: 'error', message: msg });
    } finally {
      setAcademyActionDay(null);
      setAcademyActionType(null);
    }
  };


  // Ensure one-time PIN is wiped from memory on unmount
  useEffect(() => {
    return () => {
      setCreatedCredentials(null);
      setTempPasswordModal(null);
    };
  }, []);

  const [managingTeacherStaffId, setManagingTeacherStaffId] = useState<string | null>(null);
  const [newTeacherEmail, setNewTeacherEmail] = useState('');
  const [teacherActionLoading, setTeacherActionLoading] = useState(false);
  const [teacherActionError, setTeacherActionError] = useState<string | null>(null);
  const [tempPasswordModal, setTempPasswordModal] = useState<{
    staffId: string;
    name: string;
    temporaryPassword: string;
    type: 'create' | 'reset';
  } | null>(null);
  const [copiedTempPassword, setCopiedTempPassword] = useState(false);

  const handleCreateTeacherAccount = async (staffId: string) => {
    const email = newTeacherEmail.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setTeacherActionError('يرجى إدخال بريد إلكتروني صحيح للمعلمة.');
      return;
    }
    setTeacherActionLoading(true);
    setTeacherActionError(null);
    try {
      const res = await apiClient.createTeacherAccount({ staffId, email });
      setTempPasswordModal({
        staffId: res.staffId,
        name: res.name,
        temporaryPassword: res.temporaryPassword,
        type: 'create',
      });
      setManagingTeacherStaffId(null);
      setNewTeacherEmail('');
      setActionFeedback({ type: 'success', message: `تم إنشاء حساب المعلمة ${res.name} بنجاح.` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر إنشاء الحساب.';
      setTeacherActionError(msg);
    } finally {
      setTeacherActionLoading(false);
    }
  };

  const handleResetTeacherPassword = async (staffId: string, name: string) => {
    if (!window.confirm(`هل أنت متأكدة من رغبتك في إعادة تعيين كلمة المرور للمعلمة ${name}؟`)) return;
    setTeacherActionLoading(true);
    setTeacherActionError(null);
    try {
      const res = await apiClient.resetTeacherPassword({ staffId });
      setTempPasswordModal({
        staffId: res.staffId,
        name: res.name,
        temporaryPassword: res.temporaryPassword,
        type: 'reset',
      });
      setActionFeedback({ type: 'success', message: `تم إعادة ضبط كلمة المرور للمعلمة ${res.name} بنجاح.` });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر إعادة ضبط كلمة المرور.';
      setActionFeedback({ type: 'error', message: msg });
    } finally {
      setTeacherActionLoading(false);
    }
  };

  const handleSetTeacherActive = async (staffId: string, name: string, active: boolean) => {
    const actionLabel = active ? 'تفعيل' : 'تعطيل';
    if (!window.confirm(`هل أنت متأكدة من رغبتك في ${actionLabel} حساب المعلمة ${name}؟`)) return;
    setTeacherActionLoading(true);
    setTeacherActionError(null);
    try {
      await apiClient.setTeacherActive({ staffId, active });
      setActionFeedback({
        type: 'success',
        message: active ? `تم تفعيل حساب المعلمة ${name} بنجاح.` : `تم تعطيل حساب المعلمة ${name} بنجاح.`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر تحديث حالة الحساب.';
      setActionFeedback({ type: 'error', message: msg });
    } finally {
      setTeacherActionLoading(false);
    }
  };

  const [syncingTeacherId, setSyncingTeacherId] = useState<string | null>(null);

  const handleSyncTeacherClaims = async (staffId: string, name: string) => {
    if (syncingTeacherId || teacherActionLoading) return;
    setSyncingTeacherId(staffId);
    setTeacherActionError(null);
    setActionFeedback(null);
    try {
      const res = await onSyncTeacherClaims(staffId);
      const subjNames = res.subjects
        .map((s: string) => SUBJECTS[s as SubjectId]?.name ?? s)
        .join(' · ');
      setActionFeedback({
        type: 'success',
        message: `تمت مزامنة صلاحيات ${res.name} بنجاح (${subjNames}) — الإصدار ${toArabicDigits(res.claimsVersion)}.`,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : `تعذر مزامنة صلاحيات ${name}.`;
      setActionFeedback({ type: 'error', message: msg });
    } finally {
      setSyncingTeacherId(null);
    }
  };

  const isSpellingSubject = subjectFilter === 'spelling';
  const isManualReviewSubject =
    subjectFilter === 'quran' ||
    subjectFilter === 'noor' ||
    subjectFilter === 'spelling';

  const summary = useMemo(() => {
    let totalTasks = 0;
    let completed = 0;
    let pending = 0;
    let recordingsCount = 0;
    for (const st of students) {
      const dayTasks = st.days[selectedDay];
      if (!dayTasks) continue;
      for (const subj of SUBJECT_LIST) {
        totalTasks++;
        const task = dayTasks[subj.id];
        const status = task?.status ?? 'not_started';
        if (status === 'auto_approved' || status === 'teacher_approved') {
          completed++;
        } else if (status === 'pending_review') {
          pending++;
        }
        if (task?.recording?.hasRecording) {
          recordingsCount++;
        }
      }
    }
    return {
      totalStudents: students.length,
      totalTasks,
      completed,
      pending,
      recordingsCount,
    };
  }, [students, selectedDay]);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim();
    return students.filter((s) => {
      if (classroomFilter !== 'all' && s.classroomId !== classroomFilter) {
        return false;
      }
      if (q && !s.name.includes(q) && !s.id.includes(q)) {
        return false;
      }
      const status = s.days[selectedDay]?.[subjectFilter]?.status ?? 'not_started';
      if (statusFilter !== 'all' && status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [students, classroomFilter, searchQuery, selectedDay, subjectFilter, statusFilter]);

  const classroomReports = useMemo(
    () =>
      CLASSROOM_LIST.map((cls) =>
        computeClassroomReportSummary(cls.id, students, selectedDay)
      ),
    [students, selectedDay]
  );

  const teacherSummaries = useMemo(
    () =>
      teachers.map((t) =>
        computeTeacherPerformanceSummary(t, students, selectedDay)
      ),
    [teachers, students, selectedDay]
  );

  const spellingDayStats = useMemo(
    () => computeSpellingDayStats(students, spellingStatsDay),
    [students, spellingStatsDay]
  );

  const auditHistory = useMemo(
    () =>
      extractSubmissionReviewHistory({
        students,
        allowedClassrooms:
          auditClassroomFilter === 'all'
            ? undefined
            : new Set([auditClassroomFilter]),
        allowedSubjects:
          auditSubjectFilter === 'all'
            ? undefined
            : new Set([auditSubjectFilter]),
      }),
    [students, auditClassroomFilter, auditSubjectFilter]
  );

  const detailStudent = useMemo(
    () => students.find((s) => s.id === detailStudentId) ?? null,
    [students, detailStudentId]
  );

  const handleTogglePlay = async (studentId: string, attemptNumber?: number) => {
    const suffix =
      typeof attemptNumber === 'number' ? `_att${attemptNumber}` : '';
    const playKey = `${studentId}_${selectedDay}_${subjectFilter}${suffix}`;
    if (playbackState.status === 'playing' && playbackState.key === playKey) {
      recordingService.stopPlayback();
      return;
    }
    setActionFeedback(null);
    try {
      await recordingService.playCloudRecording({
        studentId,
        day: selectedDay,
        subjectId: subjectFilter as RecordingSubjectId,
        attemptNumber,
      });
    } catch {
      // playbackState listener displays error cleanly
    }
  };

  const handleSupervisorDecision = async (
    student: StudentRecord,
    decision:
      | 'approve'
      | 'return_for_review'
      | 'save_note'
      | SpellingReviewDecision
  ) => {
    const noteKey = `${student.id}_${selectedDay}_${subjectFilter}`;
    const existingNote =
      student.days[selectedDay]?.[subjectFilter]?.teacherNote ?? '';
    const noteToSend = (notesMap[noteKey] ?? existingNote).trim();
    if (decision === 'save_note' && !noteToSend) {
      const msg = 'يرجى كتابة ملاحظة المعلمة قبل الحفظ.';
      setActionFeedback({ type: 'error', message: msg });
      setRowFeedbackMap((prev) => ({
        ...prev,
        [noteKey]: { type: 'error', message: msg },
      }));
      return;
    }
    const rowKey = `${student.id}_${selectedDay}_${subjectFilter}_${decision}`;

    setActionFeedback(null);
    setRowFeedbackMap((prev) => {
      if (!(noteKey in prev)) return prev;
      const next = { ...prev };
      delete next[noteKey];
      return next;
    });
    setSubmittingKey(rowKey);
    try {
      await onReviewTask(
        student,
        selectedDay,
        subjectFilter,
        decision,
        noteToSend || undefined
      );
      const successMessage =
        decision === 'save_note'
          ? `تم حفظ وإرسال الملاحظة للطالب ${student.name} في ${SUBJECTS[subjectFilter].name} (اليوم ${toArabicDigits(selectedDay)}).`
          : decision === 'approve'
          ? `تم الاعتماد الإشرافي لواجب ${student.name} في ${SUBJECTS[subjectFilter].name} (اليوم ${toArabicDigits(selectedDay)}).`
          : decision === 'return_for_review'
          ? `تمت إعادة واجب ${student.name} للمراجعة مع حفظ الملاحظة.`
          : `تم حفظ التقييم الإشرافي (${getSupervisorDecisionLabel(decision)}) للطالب ${student.name} في ${SUBJECTS[subjectFilter].name} (اليوم ${toArabicDigits(selectedDay)}).`;
      setActionFeedback({
        type: 'success',
        message: successMessage,
      });
      setRowFeedbackMap((prev) => ({
        ...prev,
        [noteKey]: {
          type: 'success',
          message:
            decision === 'save_note'
              ? 'تم حفظ وإرسال الملاحظة بنجاح.'
              : decision === 'approve'
              ? 'تم حفظ الاعتماد الإشرافي بنجاح.'
              : decision === 'return_for_review'
              ? 'تمت إعادة الواجب للمراجعة بنجاح.'
              : `تم حفظ (${getSupervisorDecisionLabel(decision)}) بنجاح.`,
        },
      }));
    } catch (err) {
      const errorMessage =
        err instanceof Error && err.message
          ? err.message
          : 'تعذر تنفيذ المراجعة الإشرافية.';
      setActionFeedback({
        type: 'error',
        message: errorMessage,
      });
      setRowFeedbackMap((prev) => ({
        ...prev,
        [noteKey]: {
          type: 'error',
          message: errorMessage,
        },
      }));
    } finally {
      setSubmittingKey(null);
    }
  };

  const handleExportCsv = () => {
    const header = [
      'رقم الطالب',
      'اسم الطفل',
      'الفصل',
      'النجوم',
      'الأوسمة',
      'اليوم',
      'الإنجليزية',
      'نور البيان',
      'القرآن الكريم',
      'الحساب',
      'التهجي',
    ]
      .map(escapeCsvCell)
      .join(',');

    const rows = [header];
    for (const s of filteredStudents) {
      const d = s.days[selectedDay];
      rows.push(
        [
          s.id,
          s.name,
          CLASSROOMS[s.classroomId].name,
          s.stars,
          s.badges.length,
          selectedDay,
          getStatusLabel(d?.english?.status || 'not_started'),
          getStatusLabel(d?.noor?.status || 'not_started'),
          getStatusLabel(d?.quran?.status || 'not_started'),
          getStatusLabel(d?.math?.status || 'not_started'),
          getStatusLabel(d?.spelling?.status || 'not_started'),
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    const blob = new Blob(['\uFEFF' + rows.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `world-of-legends-day-${selectedDay}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const suggestedStudentId = useMemo(
    () => suggestNextStudentId(newClassroomId, students),
    [newClassroomId, students]
  );

  const openAddStudentPanel = () => {
    setActiveTab('students');
    setShowAddStudentPanel(true);
    setCreateError(null);
    setCopiedCredentials(false);
    if (classroomFilter !== 'all') {
      setNewClassroomId(classroomFilter);
    }
  };

  const closeAddStudentPanel = () => {
    if (createSubmitting) return;
    setShowAddStudentPanel(false);
    setCreateError(null);
    setCreatedCredentials(null);
    setCopiedCredentials(false);
  };

  const dismissCreatedCredentials = () => {
    setCreatedCredentials(null);
    setCopiedCredentials(false);
  };

  const handleCopyCredentials = async () => {
    if (!createdCredentials) return;
    const text = [
      'بيانات دخول الطالب - أكاديمية الأسطورة العالمية',
      `الاسم: ${createdCredentials.name}`,
      `الفصل: ${CLASSROOMS[createdCredentials.classroomId].name} (${CLASSROOMS[createdCredentials.classroomId].grade})`,
      `رقم الطالب: ${createdCredentials.studentId}`,
      `الرمز السري (PIN): ${createdCredentials.oneTimePin}`,
    ].join('\n');

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        setCopiedCredentials(true);
        return;
      }
    } catch {
      // Fallback handled cleanly via inline message below
    }
    setCreateError(
      'تعذر النسخ التلقائي من هذا المتصفح، يمكنك تحديد البيانات ونسخها يدويًا قبل إغلاق البطاقة.'
    );
  };

  const handleCreateStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (createSubmitting || !syncReady) return;

    const cleanName = newStudentName.replace(/\s+/g, ' ').trim();
    const cleanId = normalizeAsciiDigits(newStudentId).trim();

    if (cleanName.length < 2 || cleanName.length > 80) {
      setCreateError('يرجى كتابة اسم الطفل بشكل صحيح (من حرفين إلى ٨٠ حرفًا).');
      return;
    }

    if (!/^[0-9]{4,8}$/.test(cleanId)) {
      setCreateError('رقم الطالب يجب أن يتكوّن من ٤ إلى ٨ أرقام إنجليزية.');
      return;
    }

    if (students.some((s) => s.id === cleanId)) {
      setCreateError('رقم الطالب مستخدم بالفعل في السجل الحالي، اختر رقمًا آخر.');
      return;
    }

    setCreateError(null);
    setActionFeedback(null);
    setCreatedCredentials(null);
    setCopiedCredentials(false);
    setCreateSubmitting(true);

    try {
      const response = await onCreateStudent({
        name: cleanName,
        studentId: cleanId,
        classroomId: newClassroomId,
        gender: newGender,
      });

      setCreatedCredentials({
        name: response.student.name,
        studentId: response.student.id,
        classroomId: response.student.classroomId,
        gender: response.student.avatar.gender,
        oneTimePin: response.oneTimePin,
      });
      setNewStudentName('');
      setNewStudentId('');
      setActionFeedback({
        type: 'success',
        message: `تم إنشاء حساب الطالب ${response.student.name} (#${response.student.id}) بنجاح.`,
      });
    } catch (err) {
      setCreateError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر إنشاء حساب الطالب الآن. يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setCreateSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display truncate">
              لوحة الإشراف العام: {supervisor.name}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
              <span>صلاحيات إشرافية كاملة</span>
              <span aria-hidden="true">·</span>
              <span>{toArabicDigits(students.length)} طفلًا</span>
              <span aria-hidden="true">·</span>
              <span>٤ فصول</span>
              <span aria-hidden="true">·</span>
              <span>{toArabicDigits(teachers.length)} معلمة</span>
              <span aria-hidden="true">·</span>
              <span>رحلة ١٠ أيام</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canAccessVoiceTesting && (
            <button
              type="button"
              data-testid="btn-supervisor-voice-testing"
              onClick={handleOpenVoiceDrawer}
              title="تجربة والاستماع إلى التسجيلات الصوتية المعتمدة في المنصة (للمشرفة فقط)"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Headphones className="w-4 h-4 text-indigo-700" />
              <span>اختبار أصوات المنصة (١٤)</span>
            </button>
          )}
          <button
            type="button"
            disabled={!syncReady}
            onClick={openAddStudentPanel}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            إضافة طالب
          </button>
          <button
            type="button"
            disabled={!syncReady || filteredStudents.length === 0}
            onClick={handleExportCsv}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            تصدير تقرير CSV
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            تسجيل الخروج
          </button>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {syncError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{syncError}</span>
          </div>
        )}

        {actionFeedback && (
          <div
            role={actionFeedback.type === 'error' ? 'alert' : 'status'}
            className={`p-3.5 rounded-xl border text-sm font-bold flex items-start gap-2.5 ${
              actionFeedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {actionFeedback.type === 'error' ? (
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
        )}

        {!syncReady ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 flex items-center justify-center gap-3 text-slate-700 font-bold">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
            <span>
              جارٍ تحميل السجل السحابي للأكاديمية (الأطفال والمعلمات
              والواجبات)...
            </span>
          </div>
        ) : (
          <>
            {/* Global KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">
                  إجمالي الأطفال في Firestore
                </div>
                <div className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {toArabicDigits(summary.totalStudents)}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  عبر الفصول الأربعة
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-emerald-700">
                  واجبات معتمدة (اليوم {toArabicDigits(selectedDay)})
                </div>
                <div className="text-3xl font-extrabold text-emerald-600 mt-1 tabular-nums">
                  {toArabicDigits(summary.completed)} /{' '}
                  {toArabicDigits(summary.totalTasks)}
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-amber-700">
                  تنتظر المراجعة (اليوم {toArabicDigits(selectedDay)})
                </div>
                <div className="text-3xl font-extrabold text-amber-600 mt-1 tabular-nums">
                  {toArabicDigits(summary.pending)}
                </div>
              </div>
              <div className="p-5 rounded-2xl bg-white border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">
                  المعلمات المسجلات
                </div>
                <div className="text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">
                  {toArabicDigits(teachers.filter((t) => t.active).length)} /{' '}
                  {toArabicDigits(teachers.length)}
                </div>
                <div className="text-xs text-slate-400 mt-1">
                  تسجيلات صوتية اليوم: {toArabicDigits(summary.recordingsCount)}
                </div>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('students');
                  dismissCreatedCredentials();
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'students'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                سجل الطلاب والواجبات ({toArabicDigits(students.length)})
              </button>
              <button
                type="button"
                data-supervisor-tab="spelling"
                data-supervisor-tab-academy="true"
                onClick={() => {
                  setActiveTab('spelling');
                  dismissCreatedCredentials();
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-2 ${
                  activeTab === 'spelling'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Unlock className="w-4 h-4 shrink-0" />
                <span>
                  إدارة أيام الأكاديمية ({toArabicDigits(academyOpenedDays.length)}/١٠)
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('teachers');
                  dismissCreatedCredentials();
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'teachers'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                المعلمات وتوزيع المواد ({toArabicDigits(teachers.length)})
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('reports');
                  dismissCreatedCredentials();
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'reports'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                تقارير الفصول والأداء
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('audit');
                  dismissCreatedCredentials();
                }}
                className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'audit'
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                سجل المراجعات والاعتمادات ({toArabicDigits(auditHistory.length)})
              </button>
            </div>

            {/* TAB: ACADEMY CENTRAL DAY MANAGEMENT (ALL 4 CLASSROOMS & ALL 5 SUBJECTS) */}
            {activeTab === 'spelling' && (
              <section
                aria-label="إدارة أيام الأكاديمية"
                data-supervisor-academy-days-panel="true"
                data-supervisor-spelling-panel="true"
                className="space-y-5"
              >
                <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 space-y-4">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-extrabold border border-emerald-200">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>نظام مركزي موحد للأكاديمية كلها (جميع المواد والفصول الأربعة)</span>
                      </div>
                      <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display">
                        إدارة أيام الأكاديمية (١ – ١٠)
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                        مصدر تحكم مركزي واحد يشمل الفصول الأربعة (العسل KG1، المحيط KG2، مملكة المرح KG3، القطار KG3) وجميع المواد (الإنجليزية، الرياضيات، القرآن الكريم، نور البيان، التهجي). فتح الأيام يتم تراكميًا (فتح اليوم ٣ يفتح ١ و٢ و٣)، بينما إغلاق أي يوم يتم بشكل مستقل دون التأثير على بقية الأيام.
                      </p>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 min-w-[240px] text-center space-y-1">
                      <div className="text-xs font-bold text-slate-500">
                        الأيام المفتوحة حاليًا
                      </div>
                      <div className="text-3xl font-black text-slate-900 tabular-nums">
                        {toArabicDigits(academyOpenedDays.length)} / ١٠
                      </div>
                      <div className="text-xs font-bold text-emerald-700">
                        {academyOpenedDays.length > 0
                          ? `الأيام: ${academyOpenedDays.map((d) => toArabicDigits(d)).join(' ، ')}`
                          : 'جميع الأيام مغلقة حاليًا'}
                      </div>
                      {academyUpdatedAt && (
                        <div className="text-[11px] text-slate-500 pt-1">
                          آخر تحديث: {formatShortTime(academyUpdatedAt)}
                          {academyUpdatedByName ? ` · ${academyUpdatedByName}` : ''}
                        </div>
                      )}
                    </div>
                  </div>

                  {academyActionError && (
                    <div
                      role="alert"
                      data-academy-admin-error="true"
                      className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold flex items-start gap-2"
                    >
                      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                      <span>{academyActionError}</span>
                    </div>
                  )}

                  {academyActionSuccess && (
                    <div
                      role="status"
                      data-academy-admin-success="true"
                      className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold flex items-start gap-2"
                    >
                      <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                      <span>{academyActionSuccess}</span>
                    </div>
                  )}

                  {/* 10 Days Status Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 pt-2">
                    {Array.from({ length: 10 }, (_, idx) => idx + 1).map((dayNum) => {
                      const isOpen = academyOpenedDays.includes(dayNum);
                      const isPendingThis = pendingConfirmAction?.day === dayNum;
                      const isLoadingThis = academyActionDay === dayNum;

                      return (
                        <div
                          key={dayNum}
                          data-supervisor-academy-day={dayNum}
                          data-supervisor-spelling-day={dayNum}
                          data-day-status={isOpen ? 'open' : 'locked'}
                          data-spelling-day-status={isOpen ? 'open' : 'locked'}
                          className={`p-4 rounded-2xl border-2 flex flex-col justify-between gap-3 transition-colors ${
                            isOpen
                              ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-base tabular-nums">
                              اليوم {toArabicDigits(dayNum)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                                isOpen
                                  ? 'bg-emerald-200/80 text-emerald-900'
                                  : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              {isOpen ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                  <span>مفتوح</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                                  <span>مغلق</span>
                                </>
                              )}
                            </span>
                          </div>

                          <div className="text-[11px] text-slate-600 font-medium">
                            {isOpen
                              ? 'متاح لجميع المواد والفصول الأربعة'
                              : 'مغلق لكافة المواد والفصول'}
                          </div>

                          {/* Action area */}
                          <div className="pt-2 border-t border-slate-200/60">
                            {isPendingThis ? (
                              <div
                                data-academy-confirm-box={dayNum}
                                className="bg-white p-2 rounded-xl border-2 border-amber-400 space-y-2 shadow-xs"
                              >
                                <div className="text-[11px] font-extrabold text-slate-900">
                                  {pendingConfirmAction.action === 'open'
                                    ? `تأكيد فتح اليوم ${toArabicDigits(dayNum)} وتراكميًا الأيام السابقة له؟`
                                    : `تأكيد إغلاق اليوم ${toArabicDigits(dayNum)} فقط؟`}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    data-academy-confirm-yes={dayNum}
                                    data-spelling-confirm-yes="true"
                                    disabled={isLoadingThis}
                                    onClick={() => {
                                      if (pendingConfirmAction.action === 'open') {
                                        void handleConfirmOpenAcademyDay(dayNum);
                                      } else {
                                        void handleConfirmCloseAcademyDay(dayNum);
                                      }
                                    }}
                                    className={`min-h-[34px] px-3 py-1 rounded-lg text-white text-xs font-extrabold flex items-center gap-1 cursor-pointer flex-1 justify-center ${
                                      pendingConfirmAction.action === 'open'
                                        ? 'bg-emerald-600 hover:bg-emerald-700'
                                        : 'bg-rose-600 hover:bg-rose-700'
                                    }`}
                                  >
                                    {isLoadingThis ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Check className="w-3.5 h-3.5" />
                                    )}
                                    <span>تأكيد</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isLoadingThis}
                                    onClick={() => setPendingConfirmAction(null)}
                                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 text-xs font-bold cursor-pointer"
                                  >
                                    إلغاء
                                  </button>
                                </div>
                              </div>
                            ) : isLoadingThis ? (
                              <div className="min-h-[38px] flex items-center justify-center gap-1.5 text-xs font-bold text-slate-600 bg-white/80 rounded-xl">
                                <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
                                <span>جارٍ المعالجة...</span>
                              </div>
                            ) : isOpen ? (
                              <button
                                type="button"
                                data-academy-close-day={dayNum}
                                onClick={() => {
                                  setAcademyActionError(null);
                                  setAcademyActionSuccess(null);
                                  setPendingConfirmAction({
                                    action: 'close',
                                    day: dayNum,
                                  });
                                }}
                                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span>إغلاق اليوم</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                data-academy-open-day={dayNum}
                                data-spelling-open-next-btn={dayNum}
                                onClick={() => {
                                  setAcademyActionError(null);
                                  setAcademyActionSuccess(null);
                                  setPendingConfirmAction({
                                    action: 'open',
                                    day: dayNum,
                                  });
                                }}
                                className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs transition-colors"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                <span>فتح اليوم</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Phase 3 Spelling Statistics Panel (Mutually Exclusive 5 Buckets per Day & Classroom) */}
                <div
                  data-supervisor-spelling-stats="true"
                  className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 space-y-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-display flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-rose-600 shrink-0" />
                        <span>
                          إحصائيات مادة التهجي — اليوم {toArabicDigits(spellingStatsDay)}
                        </span>
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        يُصنف كل طالب في حالة حصرية واحدة فقط لليوم المختار (مجموع الحالات الخمس يساوي إجمالي الطلاب).
                      </p>
                    </div>

                    <select
                      value={spellingStatsDay}
                      onChange={(e) => setSpellingStatsDay(Number(e.target.value))}
                      aria-label="اختيار يوم إحصائيات التهجي"
                      className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                    >
                      {Array.from({ length: 10 }, (_, idx) => idx + 1).map((d) => (
                        <option key={d} value={d}>
                          إحصائيات اليوم {toArabicDigits(d)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 tabular-nums">
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <div className="text-[11px] font-bold text-slate-500">
                        إجمالي الطلاب
                      </div>
                      <div className="text-2xl font-black text-slate-900 mt-1">
                        {toArabicDigits(spellingDayStats.totalStudents)}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200">
                      <div className="text-[11px] font-bold text-amber-800">
                        بانتظار المراجعة
                      </div>
                      <div className="text-2xl font-black text-amber-700 mt-1">
                        {toArabicDigits(spellingDayStats.pendingReviewCount)}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                      <div className="text-[11px] font-bold text-emerald-800">
                        متقن
                      </div>
                      <div className="text-2xl font-black text-emerald-700 mt-1">
                        {toArabicDigits(spellingDayStats.masteredCount)}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-sky-50 border border-sky-200">
                      <div className="text-[11px] font-bold text-sky-800">
                        يحتاج تدريبًا
                      </div>
                      <div className="text-2xl font-black text-sky-700 mt-1">
                        {toArabicDigits(spellingDayStats.needsPracticeCount)}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200">
                      <div className="text-[11px] font-bold text-rose-800">
                        إعادة التسجيل
                      </div>
                      <div className="text-2xl font-black text-rose-700 mt-1">
                        {toArabicDigits(spellingDayStats.reRecordRequestedCount)}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-200">
                      <div className="text-[11px] font-bold text-slate-600">
                        لم يُرسل
                      </div>
                      <div className="text-2xl font-black text-slate-700 mt-1">
                        {toArabicDigits(spellingDayStats.notStartedCount)}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-right text-xs tabular-nums">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <tr>
                          <th className="py-2.5 px-3 font-bold">الفصل</th>
                          <th className="py-2.5 px-3 font-bold">الطلاب</th>
                          <th className="py-2.5 px-3 font-bold text-amber-800">بانتظار المراجعة</th>
                          <th className="py-2.5 px-3 font-bold text-emerald-800">متقن</th>
                          <th className="py-2.5 px-3 font-bold text-sky-800">يحتاج تدريبًا</th>
                          <th className="py-2.5 px-3 font-bold text-rose-800">إعادة التسجيل</th>
                          <th className="py-2.5 px-3 font-bold">لم يُرسل</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {CLASSROOM_LIST.map((cls) => {
                          const row = spellingDayStats.byClassroom[cls.id];
                          return (
                            <tr key={cls.id} className="hover:bg-slate-50">
                              <td className="py-2.5 px-3 font-bold text-slate-900">
                                {cls.name} ({cls.grade})
                              </td>
                              <td className="py-2.5 px-3 font-extrabold text-slate-900">
                                {toArabicDigits(row.totalStudents)}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-amber-700">
                                {toArabicDigits(row.pendingReviewCount)}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-emerald-700">
                                {toArabicDigits(row.masteredCount)}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-sky-700">
                                {toArabicDigits(row.needsPracticeCount)}
                              </td>
                              <td className="py-2.5 px-3 font-bold text-rose-700">
                                {toArabicDigits(row.reRecordRequestedCount)}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-600">
                                {toArabicDigits(row.notStartedCount)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
            )}

            {/* TAB 1: ALL STUDENTS */}
            {activeTab === 'students' && (
              <div className="space-y-4">
                {/* Mobile-friendly Add Student Section */}
                {!showAddStudentPanel ? (
                  <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-sm sm:text-base font-extrabold text-slate-900 font-display">
                        إضافة طالب جديد من الجوال
                      </h2>
                      <p className="text-xs text-slate-600 mt-0.5">
                        أنشئي حساب الطالب واختر الفصل ونوع الشخصية مع توليد رمز سري آمن تلقائيًا دون الحاجة لكمبيوتر.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {canCorrectStudentProfile && (
                        <button
                          type="button"
                          data-testid="btn-open-profile-correction"
                          disabled={!syncReady}
                          onClick={() => setShowProfileCorrectionModal(true)}
                          className="min-h-[44px] px-4 py-2.5 rounded-xl border border-indigo-300 bg-white hover:bg-indigo-50 disabled:opacity-50 text-indigo-800 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                        >
                          <UserCheck className="w-4 h-4" />
                          تصحيح اسم/شخصية طالب (4011)
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={openAddStudentPanel}
                        className="min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <UserPlus className="w-4 h-4" />
                        فتح نموذج إضافة طالب
                      </button>
                    </div>
                  </div>
                ) : (
                  <section
                    aria-label="إضافة طالب جديد"
                    className="p-4 sm:p-6 rounded-2xl bg-white border-2 border-emerald-200 shadow-sm space-y-5"
                  >
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                          <UserPlus className="w-5 h-5" />
                        </div>
                        <div>
                          <h2 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
                            إضافة طالب جديد
                          </h2>
                          <p className="text-xs text-slate-500">
                            يُنشئ الحساب آليًا في نظام الدخول وقاعدة البيانات مع رمز سري يُعرض لمرة واحدة فقط.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={createSubmitting}
                        onClick={closeAddStudentPanel}
                        aria-label="إغلاق نموذج إضافة طالب"
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    {createError && (
                      <div
                        role="alert"
                        className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold flex items-start gap-2"
                      >
                        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                        <span>{createError}</span>
                      </div>
                    )}

                    {createdCredentials && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="p-4 sm:p-5 rounded-2xl bg-amber-50 border-2 border-amber-300 space-y-4"
                      >
                        <div className="flex items-start gap-2.5">
                          <KeyRound className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                          <div>
                            <h3 className="text-base font-extrabold text-slate-900">
                              بطاقة بيانات الدخول (تُعرض لمرة واحدة فقط)
                            </h3>
                            <p className="text-xs text-amber-900 font-semibold mt-0.5 leading-relaxed">
                              تنبيه أمني: انسخي هذه البيانات أو احفظيها الآن. بمجرد إغلاق هذه البطاقة سيُخفى الرمز السري نهائيًا ولا يمكن استعادته.
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white p-3.5 rounded-xl border border-amber-200 text-sm">
                          <div>
                            <div className="text-xs text-slate-500">اسم الطالب</div>
                            <div className="font-extrabold text-slate-900 mt-0.5">
                              {createdCredentials.name}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-slate-500">الفصل</div>
                            <div className="font-bold text-slate-800 mt-0.5">
                              {CLASSROOMS[createdCredentials.classroomId].name} (
                              {CLASSROOMS[createdCredentials.classroomId].grade})
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-slate-500">رقم الطالب</div>
                            <div
                              dir="ltr"
                              className="font-mono-num text-lg font-extrabold text-slate-900 text-right mt-0.5 select-all"
                            >
                              {createdCredentials.studentId}
                            </div>
                          </div>
                          <div>
                            <div className="text-xs text-slate-500">
                              الرمز السري (PIN)
                            </div>
                            <div
                              dir="ltr"
                              className="font-mono-num text-2xl font-extrabold text-emerald-700 tracking-widest text-right mt-0.5 select-all"
                            >
                              {createdCredentials.oneTimePin}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyCredentials()}
                            className="min-h-[44px] flex-1 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
                          >
                            {copiedCredentials ? (
                              <>
                                <Check className="w-4 h-4 text-emerald-400" />
                                تم نسخ بيانات الدخول
                              </>
                            ) : (
                              <>
                                <Copy className="w-4 h-4" />
                                نسخ بيانات الدخول
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={dismissCreatedCredentials}
                            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-amber-300 bg-white hover:bg-amber-100 text-slate-800 text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <EyeOff className="w-4 h-4" />
                            تم الحفظ — إخفاء البطاقة
                          </button>
                        </div>
                      </div>
                    )}

                    <form onSubmit={handleCreateStudentSubmit} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label
                            htmlFor="new-student-name"
                            className="block text-sm font-bold text-slate-700 mb-1.5"
                          >
                            اسم الطفل الثلاثي أو الثنائي
                          </label>
                          <input
                            id="new-student-name"
                            type="text"
                            maxLength={80}
                            autoComplete="off"
                            value={newStudentName}
                            onChange={(e) => setNewStudentName(e.target.value)}
                            placeholder="مثال: زهرة محمد الأحمد"
                            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            required
                            disabled={createSubmitting}
                          />
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label
                              htmlFor="new-student-id"
                              className="block text-sm font-bold text-slate-700"
                            >
                              رقم الطالب (٤ إلى ٨ أرقام)
                            </label>
                            <button
                              type="button"
                              disabled={createSubmitting}
                              onClick={() => setNewStudentId(suggestedStudentId)}
                              className="text-xs font-bold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                            >
                              اقتراح رقم: {suggestedStudentId}
                            </button>
                          </div>
                          <input
                            id="new-student-id"
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            maxLength={8}
                            autoComplete="off"
                            dir="ltr"
                            value={newStudentId}
                            onChange={(e) =>
                              setNewStudentId(
                                normalizeAsciiDigits(e.target.value).slice(0, 8)
                              )
                            }
                            placeholder={`مثال: ${suggestedStudentId}`}
                            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-slate-300 text-base font-mono-num text-right text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            required
                            disabled={createSubmitting}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="block text-sm font-bold text-slate-700 mb-2">
                          اختيار الفصل
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          {CLASSROOM_LIST.map((cls) => {
                            const selected = newClassroomId === cls.id;
                            const liveCount = students.filter(
                              (st) => st.classroomId === cls.id
                            ).length;
                            return (
                              <button
                                key={cls.id}
                                type="button"
                                disabled={createSubmitting}
                                aria-pressed={selected}
                                onClick={() => setNewClassroomId(cls.id)}
                                className={`min-h-[52px] p-3 rounded-xl border-2 text-right transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-emerald-600 bg-emerald-50 text-slate-900'
                                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-extrabold text-sm">
                                    {cls.name}
                                  </span>
                                  <span className="text-xs font-bold text-slate-500">
                                    {cls.grade}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500 mt-1 tabular-nums">
                                  المعتمد: {toArabicDigits(cls.count)} · المسجل:{' '}
                                  {toArabicDigits(liveCount)}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <div className="block text-sm font-bold text-slate-700 mb-2">
                          نوع الشخصية
                        </div>
                        <div className="grid grid-cols-2 gap-3 max-w-md">
                          <button
                            type="button"
                            disabled={createSubmitting}
                            aria-pressed={newGender === 'girl'}
                            onClick={() => setNewGender('girl')}
                            className={`min-h-[48px] px-4 py-2.5 rounded-xl border-2 text-sm font-extrabold transition-colors cursor-pointer ${
                              newGender === 'girl'
                                ? 'border-pink-500 bg-pink-50 text-pink-900'
                                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            بنت
                          </button>
                          <button
                            type="button"
                            disabled={createSubmitting}
                            aria-pressed={newGender === 'boy'}
                            onClick={() => setNewGender('boy')}
                            className={`min-h-[48px] px-4 py-2.5 rounded-xl border-2 text-sm font-extrabold transition-colors cursor-pointer ${
                              newGender === 'boy'
                                ? 'border-sky-600 bg-sky-50 text-sky-900'
                                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            ولد
                          </button>
                        </div>
                      </div>

                      <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <button
                          type="submit"
                          disabled={createSubmitting || !syncReady}
                          className="min-h-[48px] px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-base font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                        >
                          {createSubmitting ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" />
                              جارٍ إنشاء حساب الطالب...
                            </>
                          ) : (
                            <>
                              <UserPlus className="w-5 h-5" />
                              إنشاء حساب الطالب
                            </>
                          )}
                        </button>
                        <span className="text-xs text-slate-500">
                          يتم توليد الرمز السري وتجزئته في الخادم دون حفظه نصيًا.
                        </span>
                      </div>
                    </form>
                  </section>
                )}

                <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center gap-3">
                  <select
                    value={selectedDay}
                    onChange={(e) => setSelectedDay(Number(e.target.value))}
                    aria-label="اختيار اليوم"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        اليوم {toArabicDigits(d)}
                      </option>
                    ))}
                  </select>

                  <select
                    value={classroomFilter}
                    onChange={(e) =>
                      setClassroomFilter(e.target.value as ClassroomId | 'all')
                    }
                    aria-label="تصفية حسب الفصل"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">
                      كل الفصول ({toArabicDigits(students.length)})
                    </option>
                    {CLASSROOM_LIST.map((c) => {
                      const liveCount = students.filter(
                        (st) => st.classroomId === c.id
                      ).length;
                      return (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.grade} · {toArabicDigits(liveCount)})
                        </option>
                      );
                    })}
                  </select>

                  <select
                    value={subjectFilter}
                    onChange={(e) =>
                      setSubjectFilter(e.target.value as SubjectId)
                    }
                    aria-label="اختيار المادة"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    {SUBJECT_LIST.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        مادة: {sub.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={statusFilter}
                    onChange={(e) =>
                      setStatusFilter(e.target.value as TaskStatus | 'all')
                    }
                    aria-label="تصفية حسب الحالة"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">كل الحالات</option>
                    <option value="pending_review">بانتظار المراجعة</option>
                    <option value="teacher_approved">معتمد / متقن</option>
                    <option value="needs_practice">يحتاج تدريبًا</option>
                    <option value="re_record_requested">مطلوب إعادة التسجيل</option>
                    <option value="auto_approved">معتمد تلقائيًا</option>
                    <option value="not_started">لم يبدأ</option>
                  </select>

                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث بالاسم أو الرقم..."
                      className="w-full pr-10 pl-4 py-2 rounded-xl border border-slate-300 text-sm"
                    />
                  </div>
                </div>

                {subjectFilter === 'english' ? (
                  <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-950 text-xs font-medium">
                    مادة <strong>الإنجليزية</strong>: فصلا <strong>العسل (KG1)</strong> و<strong>المحيط (KG2)</strong> يُصححان تلقائيًا، بينما يعتمد فصلا <strong>القطار</strong> و<strong>مملكة المرح</strong> (منهج English كبرى) على التسجيل الصوتي والمراجعة اليدوية (+١ نجمة تسليم، +١ نجمة اعتماد ووسام «نجم الإنجليزية»).
                  </div>
                ) : !isManualReviewSubject ? (
                  <div className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-medium">
                    مادة <strong>{SUBJECTS[subjectFilter].name}</strong> تُصحح
                    تلقائيًا عبر الخادم ولا تقبل المراجعة أو الاعتماد اليدوي.
                    للمراجعة الإشرافية، اختر القرآن الكريم أو نور البيان أو التهجي أو الإنجليزية (لصفّي القطار ومملكة المرح).
                  </div>
                ) : isSpellingSubject ? (
                  <div className="p-3.5 rounded-xl bg-rose-50/80 border border-rose-200 text-rose-950 text-xs font-medium">
                    مادة <strong>التهجي</strong> تدعم التقييم الإشرافي الثلاثي (متقن / يحتاج تدريبًا / إعادة التسجيل) مع حفظ جميع المحاولات السابقة ودون احتساب نجوم.
                  </div>
                ) : subjectFilter === 'noor' && selectedDay === 1 ? (
                  <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-950 text-xs font-medium">
                    مادة <strong>نور البيان — اليوم الأول</strong> لفصلي الصغرى (العسل والمحيط) تدعم التقييم الثلاثي (متقن / يحتاج تدريبًا / إعادة التسجيل) مع حفظ جميع المحاولات وتطبيق نظام نجوم نور البيان (+١ تسليم، +١ اعتماد ووسام «قارئ نور البيان»).
                  </div>
                ) : null}

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  {filteredStudents.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      لا توجد سجلات طلاب مطابقة للتصفية الحالية في Firestore.
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-[580px] overflow-y-auto">
                      <table className="w-full text-right text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 sticky top-0 text-slate-600 z-10">
                          <tr>
                            <th className="py-3 px-4 font-bold">الطفل</th>
                            <th className="py-3 px-4 font-bold">الفصل</th>
                            <th className="py-3 px-4 font-bold">النجوم</th>
                            <th className="py-3 px-4 font-bold">حالة المادة</th>
                            <th className="py-3 px-4 font-bold">
                              التسجيل والملاحظة
                            </th>
                            <th className="py-3 px-4 font-bold">
                              الإجراء الإشرافي
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredStudents.map((s) => {
                            const task = s.days[selectedDay]?.[subjectFilter] || {
                              status: 'not_started' as TaskStatus,
                            };
                            const noteKey = `${s.id}_${selectedDay}_${subjectFilter}`;
                            const playKey = `${s.id}_${selectedDay}_${subjectFilter}`;
                            const isPlaying =
                              playbackState.status === 'playing' &&
                              playbackState.key === playKey;
                            const isAudioLoading =
                              playbackState.status === 'loading' &&
                              playbackState.key === playKey;
                            const audioError =
                              playbackState.status === 'error' &&
                              playbackState.key === playKey
                                ? playbackState.error
                                : undefined;
                            const approveBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${subjectFilter}_approve`;
                            const returnBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${subjectFilter}_return_for_review`;
                            const masteredBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${subjectFilter}_mastered`;
                            const needsPracticeBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${subjectFilter}_needs_practice`;
                            const reRecordBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${subjectFilter}_re_record`;
                            const saveNoteBusy =
                              submittingKey ===
                              `${s.id}_${selectedDay}_${subjectFilter}_save_note`;
                            const rowBusy =
                              approveBusy ||
                              returnBusy ||
                              masteredBusy ||
                              needsPracticeBusy ||
                              reRecordBusy ||
                              saveNoteBusy;
                            const rowIsManualReview =
                              isManualReviewSubject ||
                              (subjectFilter === 'english' &&
                                isEnglishKubraClassroom(s.classroomId));
                            const rowSupportsTeacherNote =
                              rowIsManualReview || subjectFilter === 'english';
                            const rowUsesThreeWay = usesThreeWayEvaluation(
                              subjectFilter,
                              s.classroomId,
                              selectedDay
                            );
                            const rowAttempts = rowUsesThreeWay
                              ? task.attempts ?? []
                              : [];

                            return (
                              <tr key={s.id} className="hover:bg-slate-50">
                                <td className="py-3 px-4 align-top">
                                  <div className="font-bold text-slate-900">
                                    {s.name}
                                  </div>
                                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                                    #{s.id}
                                  </div>
                                </td>
                                <td className="py-3 px-4 align-top text-slate-600 whitespace-nowrap">
                                  {CLASSROOMS[s.classroomId].name} (
                                  {CLASSROOMS[s.classroomId].grade})
                                </td>
                                <td className="py-3 px-4 align-top tabular-nums space-y-1 whitespace-nowrap">
                                  <div className="font-bold text-amber-600">
                                    {toArabicDigits(s.stars)} نجمة ·{' '}
                                    {toArabicDigits(s.badges.length)} وسام
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setDetailStudentId(s.id)}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 hover:text-sky-900 cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5" />
                                    سجل ١٠ أيام
                                  </button>
                                </td>
                                <td className="py-3 px-4 align-top space-y-1">
                                  <span
                                    className={`inline-flex items-center gap-1 font-semibold ${
                                      task.status === 'teacher_approved' ||
                                      task.status === 'auto_approved'
                                        ? 'text-emerald-700'
                                        : task.status === 'needs_practice'
                                        ? 'text-sky-700'
                                        : task.status === 're_record_requested'
                                        ? 'text-rose-700'
                                        : task.status === 'pending_review'
                                        ? 'text-amber-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {task.status === 'pending_review' && (
                                      <Clock className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    {(task.status === 'teacher_approved' ||
                                      task.status === 'auto_approved') && (
                                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    {task.status === 'needs_practice' && (
                                      <MessageSquareText className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    {task.status === 're_record_requested' && (
                                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                    {rowUsesThreeWay && task.spellingEvaluation
                                      ? getSpellingEvaluationLabel(task.spellingEvaluation)
                                      : getStatusLabel(task.status)}
                                  </span>
                                  {rowUsesThreeWay &&
                                    rowAttempts.length > 0 && (
                                      <div className="text-[11px] text-slate-500 tabular-nums">
                                        المحاولات: {toArabicDigits(rowAttempts.length)}
                                      </div>
                                    )}
                                  {rowIsManualReview &&
                                    !isSpellingSubject &&
                                    typeof task.awardedTier === 'number' &&
                                    task.awardedTier > 0 && (
                                      <div className="text-[11px] text-slate-500">
                                        {task.awardedTier >= 2
                                          ? 'نجمة تسليم + نجمة اعتماد'
                                          : 'نجمة تسليم فقط'}
                                      </div>
                                    )}
                                  {!rowIsManualReview &&
                                    typeof task.score === 'number' && (
                                      <div className="text-[11px] text-slate-500 tabular-nums">
                                        الدرجة: {toArabicDigits(task.score)}٪
                                      </div>
                                    )}
                                  {task.reviewedBy && (
                                    <div className="text-[11px] text-slate-400">
                                      {task.reviewedBy} ·{' '}
                                      {formatShortTime(task.reviewedAt)}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 align-top space-y-1.5 min-w-[230px]">
                                  {rowIsManualReview &&
                                    task.recording?.hasRecording && (
                                      <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                          <button
                                            type="button"
                                            disabled={isAudioLoading}
                                            onClick={() =>
                                              void handleTogglePlay(s.id)
                                            }
                                            className="px-2.5 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                          >
                                            {isAudioLoading ? (
                                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                            ) : isPlaying ? (
                                              <Square className="w-3.5 h-3.5" />
                                            ) : (
                                              <Volume2 className="w-3.5 h-3.5" />
                                            )}
                                            {isPlaying
                                              ? 'إيقاف'
                                              : 'استماع للتسجيل'}
                                          </button>
                                          <span className="text-[11px] text-slate-500 tabular-nums">
                                            {toArabicDigits(
                                              Math.round(
                                                task.recording.durationSec
                                              )
                                            )}
                                            ث ·{' '}
                                            {formatRecordingSizeMb(
                                              task.recording.sizeBytes
                                            )}
                                          </span>
                                        </div>
                                        {audioError && (
                                          <div className="text-[11px] text-rose-700 font-semibold">
                                            {audioError}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  {rowUsesThreeWay &&
                                    rowAttempts.length > 0 && (
                                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                                        <div className="text-[10px] font-bold text-slate-600 flex items-center gap-1">
                                          <History className="w-3 h-3" />
                                          <span>سجل المحاولات ({toArabicDigits(rowAttempts.length)})</span>
                                        </div>
                                        {rowAttempts.map((att) => {
                                          const attKey = `${s.id}_${selectedDay}_${subjectFilter}_att${att.attemptNumber}`;
                                          const attPlaying =
                                            playbackState.status === 'playing' &&
                                            playbackState.key === attKey;
                                          const attLoading =
                                            playbackState.status === 'loading' &&
                                            playbackState.key === attKey;
                                          return (
                                            <div
                                              key={att.attemptNumber}
                                              className="flex items-center justify-between gap-1 text-[11px]"
                                            >
                                              <button
                                                type="button"
                                                disabled={attLoading}
                                                onClick={() =>
                                                  void handleTogglePlay(
                                                    s.id,
                                                    att.attemptNumber
                                                  )
                                                }
                                                className="inline-flex items-center gap-1 font-bold text-teal-800 hover:text-teal-950 cursor-pointer"
                                              >
                                                {attLoading ? (
                                                  <Loader2 className="w-3 h-3 animate-spin" />
                                                ) : attPlaying ? (
                                                  <Square className="w-3 h-3" />
                                                ) : (
                                                  <Volume2 className="w-3 h-3" />
                                                )}
                                                <span>
                                                  محاولة {toArabicDigits(att.attemptNumber)} (
                                                  {toArabicDigits(Math.round(att.durationSec))}ث)
                                                </span>
                                              </button>
                                              {att.evaluation && (
                                                <span className="text-slate-500 font-semibold">
                                                  {getSpellingEvaluationLabel(att.evaluation)}
                                                </span>
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}
                                  {rowSupportsTeacherNote ? (
                                    task.status === 'not_started' ? (
                                      <span className="text-xs text-slate-400">
                                        بانتظار حل الطالب لإضافة الملاحظة
                                      </span>
                                    ) : (
                                      <div className="space-y-1.5 max-w-[270px]">
                                        <label
                                          htmlFor={`sup-note-${noteKey}`}
                                          className="block text-[11px] font-bold text-slate-700"
                                        >
                                          ملاحظة المعلمة
                                        </label>
                                        <input
                                          id={`sup-note-${noteKey}`}
                                          type="text"
                                          maxLength={300}
                                          value={
                                            notesMap[noteKey] ??
                                            task.teacherNote ??
                                            ''
                                          }
                                          onChange={(e) =>
                                            setNotesMap((prev) => ({
                                              ...prev,
                                              [noteKey]: e.target.value,
                                            }))
                                          }
                                          placeholder="اكتب ملاحظة تشجيعية أو إشرافية..."
                                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                                        />
                                        <div className="flex flex-wrap gap-1">
                                          {SUPERVISOR_NOTE_PRESETS.map(
                                            (preset) => (
                                              <button
                                                key={preset}
                                                type="button"
                                                disabled={rowBusy}
                                                onClick={() =>
                                                  setNotesMap((prev) => ({
                                                    ...prev,
                                                    [noteKey]: preset,
                                                  }))
                                                }
                                                className="px-2 py-0.5 rounded-md border border-amber-200 bg-amber-50 hover:bg-amber-100 disabled:opacity-50 text-[10px] font-bold text-amber-900 cursor-pointer"
                                              >
                                                {preset}
                                              </button>
                                            )
                                          )}
                                        </div>
                                        <button
                                          type="button"
                                          data-save-note-btn="true"
                                          disabled={
                                            rowBusy ||
                                            !(
                                              notesMap[noteKey] ??
                                              task.teacherNote ??
                                              ''
                                            ).trim()
                                          }
                                          onClick={() =>
                                            void handleSupervisorDecision(
                                              s,
                                              'save_note'
                                            )
                                          }
                                          className="px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-[11px] font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                                        >
                                          {saveNoteBusy && (
                                            <Loader2 className="w-3 h-3 animate-spin" />
                                          )}
                                          <span>حفظ وإرسال الملاحظة</span>
                                        </button>
                                      </div>
                                    )
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      —
                                    </span>
                                  )}
                                </td>
                                <td className="py-3 px-4 align-top">
                                  {!rowIsManualReview ? (
                                    <span className="text-xs font-semibold text-slate-500">
                                      تصحيح تلقائي
                                    </span>
                                  ) : task.status === 'not_started' ? (
                                    <span className="text-xs text-slate-400">
                                      لم يرسل الطالب بعد
                                    </span>
                                  ) : rowUsesThreeWay ? (
                                    <div className="flex flex-col items-stretch gap-1 min-w-[130px]">
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleSupervisorDecision(s, 'mastered')
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1"
                                      >
                                        {masteredBusy && (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        )}
                                        متقن
                                      </button>
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleSupervisorDecision(
                                            s,
                                            'needs_practice'
                                          )
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1"
                                      >
                                        {needsPracticeBusy && (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        )}
                                        يحتاج تدريبًا
                                      </button>
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleSupervisorDecision(s, 're_record')
                                        }
                                        className="px-2.5 py-1 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-800 text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1"
                                      >
                                        {reRecordBusy ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <RefreshCw className="w-3 h-3" />
                                        )}
                                        إعادة التسجيل
                                      </button>
                                    </div>
                                  ) : (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleSupervisorDecision(
                                            s,
                                            'approve'
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                                      >
                                        {approveBusy && (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        )}
                                        {task.status === 'teacher_approved'
                                          ? 'تحديث الملاحظة'
                                          : 'اعتماد إشرافي'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={() =>
                                          void handleSupervisorDecision(
                                            s,
                                            'return_for_review'
                                          )
                                        }
                                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 disabled:opacity-60 text-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap inline-flex items-center gap-1"
                                      >
                                        {returnBusy ? (
                                          <Loader2 className="w-3 h-3 animate-spin" />
                                        ) : (
                                          <RotateCcw className="w-3 h-3" />
                                        )}
                                        إعادة
                                      </button>
                                    </div>
                                  )}
                                  {rowFeedbackMap[noteKey] && (
                                    <div
                                      role={
                                        rowFeedbackMap[noteKey].type === 'error'
                                          ? 'alert'
                                          : 'status'
                                      }
                                      data-row-feedback={rowFeedbackMap[noteKey].type}
                                      className={`mt-2 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-start gap-1.5 max-w-[220px] ${
                                        rowFeedbackMap[noteKey].type === 'error'
                                          ? 'bg-rose-50 border-rose-200 text-rose-800'
                                          : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                      }`}
                                    >
                                      {rowFeedbackMap[noteKey].type === 'error' ? (
                                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      ) : (
                                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                      )}
                                      <span>{rowFeedbackMap[noteKey].message}</span>
                                    </div>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 2: TEACHERS & PERFORMANCE */}
            {activeTab === 'teachers' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm">
                  <div>
                    <h2 className="text-base font-extrabold text-slate-900 font-display">
                      إدارة الكادر التعليمي (المعلمات المعتمدات)
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      إدارة حسابات المعلمات الـ5 المعتمدات في النظام، إنشاء حسابات المصادقة، إعادة تعيين كلمات المرور، والتعطيل أو التفعيل.
                    </p>
                  </div>
                </div>

                {/* Temporary Password Modal / Card */}
                {tempPasswordModal && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                        <div className="flex items-center gap-2 text-emerald-700">
                          <KeyRound className="w-5 h-5" />
                          <h3 className="font-bold text-base text-slate-900 font-display">
                            {tempPasswordModal.type === 'create' ? 'تم إنشاء حساب المعلمة بنجاح' : 'تم إعادة تعيين كلمة المرور'}
                          </h3>
                        </div>
                        <button
                          onClick={() => setTempPasswordModal(null)}
                          className="p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                        >
                          <X className="w-5 h-5" />
                        </button>
                      </div>

                      <div className="space-y-3 text-xs text-slate-600">
                        <p>
                          المعلمة: <strong className="text-slate-900 font-bold">{tempPasswordModal.name}</strong>
                        </p>
                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
                          <span className="block font-bold text-amber-900">كلمة المرور المؤقتة (تظهر مرة واحدة فقط):</span>
                          <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-amber-300 font-mono text-sm font-bold text-slate-900 select-all">
                            <span className="truncate ml-2">{tempPasswordModal.temporaryPassword}</span>
                            <button
                              onClick={() => {
                                navigator.clipboard.writeText(tempPasswordModal.temporaryPassword);
                                setCopiedTempPassword(true);
                                setTimeout(() => setCopiedTempPassword(false), 3000);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-sans text-xs font-bold hover:bg-emerald-700 transition-colors flex items-center gap-1.5 shrink-0"
                            >
                              {copiedTempPassword ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                              {copiedTempPassword ? 'تم النسخ' : 'نسخ'}
                            </button>
                          </div>
                        </div>
                        <p className="text-amber-800 bg-amber-50/50 p-3 rounded-xl border border-amber-100 leading-relaxed">
                          <strong>تنبيه هام:</strong> يرجى إرسال كلمة المرور المؤقتة للمعلمة بطريقة آمنة وتوجيهها لتغييرها عند أول تسجيل دخول للنظام. لن يتم عرض كلمة المرور مرة أخرى ولن يتم تخزينها.
                        </p>
                      </div>

                      <div className="pt-2">
                        <button
                          onClick={() => setTempPasswordModal(null)}
                          className="w-full py-3 rounded-2xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800 transition-colors shadow-sm"
                        >
                          إغلاق النافذة
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                  {STAFF_ACCOUNTS.filter((s) => s.role === 'teacher').map((staff) => {
                    const tSummary = teacherSummaries.find((ts) => ts.teacher.staffId === staff.id);
                    const isCreated = Boolean(tSummary);
                    const isActive = tSummary ? tSummary.teacher.active : false;
                    const isManaging = managingTeacherStaffId === staff.id;

                    return (
                      <div
                        key={staff.id}
                        className="p-6 rounded-3xl bg-white border border-slate-200/80 shadow-sm hover:shadow-md transition-all space-y-4 flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h3 className="font-extrabold text-lg text-slate-900 font-display">
                                {staff.name}
                              </h3>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {staff.title}
                              </p>
                            </div>
                            <span
                              className={`text-xs font-extrabold px-2.5 py-1 rounded-full shrink-0 ${
                                !isCreated
                                  ? 'bg-amber-100 text-amber-800'
                                  : isActive
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {!isCreated ? 'غير منشأ' : isActive ? 'نشط' : 'معطل'}
                            </span>
                          </div>

                          <div className="pt-2 border-t border-slate-100 text-xs text-slate-600 space-y-1">
                            <div>
                              المواد:{' '}
                              {staff.subjects
                                .map((sub) => SUBJECTS[sub]?.name ?? sub)
                                .join(' · ')}
                            </div>
                            <div>
                              الفصول:{' '}
                              {staff.classrooms
                                .map((c) => CLASSROOMS[c]?.name ?? c)
                                .join(' · ')}
                            </div>
                          </div>

                          {isCreated && tSummary && (
                            <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs tabular-nums text-slate-600">
                              <div>
                                <span className="text-slate-400">الطلاب: </span>
                                <strong className="text-slate-900">
                                  {toArabicDigits(tSummary.assignedStudentCount)}
                                </strong>
                              </div>
                              <div>
                                <span className="text-slate-400">إنجاز ١٠ أيام: </span>
                                <strong className="text-emerald-700">
                                  {toArabicDigits(tSummary.tenDayCompletionPct)}٪
                                </strong>
                              </div>
                              <div>
                                <span className="text-slate-400">معتمد اليوم {toArabicDigits(selectedDay)}: </span>
                                <strong className="text-slate-900">
                                  {toArabicDigits(tSummary.dayApprovedCount)}
                                </strong>
                              </div>
                              <div>
                                <span className="text-slate-400">بانتظار المراجعة: </span>
                                <strong className="text-amber-700">
                                  {toArabicDigits(tSummary.dayPendingCount)}
                                </strong>
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Action Controls */}
                        <div className="pt-3 border-t border-slate-100 space-y-2">
                          {!isCreated ? (
                            <div>
                              {isManaging ? (
                                <div className="space-y-2.5 bg-slate-50 p-3.5 rounded-2xl border border-slate-200">
                                  <label className="block text-xs font-bold text-slate-700">
                                    البريد الإلكتروني للمعلمة:
                                  </label>
                                  <input
                                    type="email"
                                    placeholder="teacher@academy.test"
                                    value={newTeacherEmail}
                                    onChange={(e) => setNewTeacherEmail(e.target.value)}
                                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-sky-500"
                                  />
                                  {teacherActionError && (
                                    <p className="text-[11px] text-rose-600 font-medium">{teacherActionError}</p>
                                  )}
                                  <div className="flex items-center gap-2 pt-1">
                                    <button
                                      disabled={teacherActionLoading}
                                      onClick={() => handleCreateTeacherAccount(staff.id)}
                                      className="flex-1 py-2 rounded-xl bg-sky-600 text-white font-bold text-xs hover:bg-sky-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 shadow-sm"
                                    >
                                      {teacherActionLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                                      تأكيد الإنشاء
                                    </button>
                                    <button
                                      onClick={() => {
                                        setManagingTeacherStaffId(null);
                                        setNewTeacherEmail('');
                                        setTeacherActionError(null);
                                      }}
                                      className="px-3 py-2 rounded-xl bg-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-300 transition-colors"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <button
                                  onClick={() => {
                                    setManagingTeacherStaffId(staff.id);
                                    setNewTeacherEmail('');
                                    setTeacherActionError(null);
                                  }}
                                  className="w-full py-2.5 rounded-2xl bg-sky-600 text-white font-bold text-xs hover:bg-sky-700 transition-colors flex items-center justify-center gap-2 shadow-sm"
                                >
                                  <UserPlus className="w-4 h-4" />
                                  إنشاء حساب
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {tSummary &&
                                staff.subjects.some(
                                  (sub) => !tSummary.teacher.subjects.includes(sub)
                                ) && (
                                  <div className="px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-900">
                                    تحتاج مزامنة صلاحية التهجي مع الخادم
                                  </div>
                                )}
                              <button
                                type="button"
                                data-sync-teacher-claims={staff.id}
                                disabled={
                                  teacherActionLoading ||
                                  syncingTeacherId === staff.id
                                }
                                onClick={() =>
                                  void handleSyncTeacherClaims(staff.id, staff.name)
                                }
                                className="w-full py-2 rounded-2xl bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold text-xs hover:bg-indigo-100 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                {syncingTeacherId === staff.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <RefreshCw className="w-3.5 h-3.5" />
                                )}
                                مزامنة الصلاحيات
                              </button>
                              <button
                                disabled={teacherActionLoading}
                                onClick={() => handleResetTeacherPassword(staff.id, staff.name)}
                                className="w-full py-2 rounded-2xl bg-slate-100 text-slate-700 font-bold text-xs hover:bg-slate-200 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                              >
                                <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                                إعادة ضبط كلمة المرور
                              </button>
                              <button
                                disabled={teacherActionLoading}
                                onClick={() => handleSetTeacherActive(staff.id, staff.name, !isActive)}
                                className={`w-full py-2 rounded-2xl font-bold text-xs transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5 ${
                                  isActive
                                    ? 'bg-rose-50 text-rose-700 hover:bg-rose-100 border border-rose-200'
                                    : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200'
                                }`}
                              >
                                {isActive ? (
                                  <>
                                    <Square className="w-3.5 h-3.5" />
                                    تعطيل الحساب
                                  </>
                                ) : (
                                  <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    تفعيل الحساب
                                  </>
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 3: CLASSROOM REPORTS */}
            {activeTab === 'reports' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-white border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  <strong>توضيح احتساب النجوم في التقارير:</strong> تُحسب{' '}
                  <strong>نجمة التسليم (+١)</strong> عند إرسال الطالب واجب
                  القرآن أو نور البيان أو English كبرى (القطار ومملكة المرح) لأول مرة، ولا تُعد اعتمادًا للإتقان. أما{' '}
                  <strong>نجمة الاعتماد (+١ إضافية)</strong> فتُمنح مرة واحدة
                  فقط عند اعتماد المعلمة أو المشرفة. بينما واجبات الإنجليزية
                  في العسل والمحيط والحساب تُمنح <strong>(+٢ نجمة)</strong> تلقائيًا عند الإجابة
                  الصحيحة.
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {classroomReports.map((rep) => {
                    const cls = CLASSROOMS[rep.classroomId];
                    return (
                      <div
                        key={cls.id}
                        className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <h3 className="text-lg font-extrabold text-slate-900 font-display">
                              {cls.name} ({cls.grade})
                            </h3>
                            <p className="text-xs text-slate-500">
                              {cls.districtName} · إجمالي النجوم:{' '}
                              {toArabicDigits(rep.totalStars)}
                            </p>
                          </div>
                          <span className="text-sm font-bold text-slate-700 tabular-nums">
                            {toArabicDigits(rep.studentCount)} طفلًا
                          </span>
                        </div>

                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                            <span>
                              إنجاز اليوم {toArabicDigits(selectedDay)}:{' '}
                              {toArabicDigits(rep.dayCompletionPct)}٪
                            </span>
                            <span>
                              إجمالي ١٠ أيام:{' '}
                              {toArabicDigits(rep.tenDayCompletionPct)}٪
                            </span>
                          </div>
                          <div className="w-full h-3 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              style={{
                                width: `${rep.dayCompletionPct}%`,
                                backgroundColor: cls.primaryColor,
                              }}
                              className="h-full rounded-full transition-all"
                            />
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-2 text-xs tabular-nums">
                          <div>
                            <div className="text-slate-500">نجوم تسليم يدوي</div>
                            <div className="font-bold text-amber-700 mt-0.5">
                              {toArabicDigits(rep.manualSubmissionStarsCount)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">نجوم اعتماد يدوي</div>
                            <div className="font-bold text-emerald-700 mt-0.5">
                              {toArabicDigits(rep.manualApprovalStarsCount)}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">إنجاز تلقائي</div>
                            <div className="font-bold text-sky-700 mt-0.5">
                              {toArabicDigits(rep.autoApprovedCount)}
                            </div>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-slate-100 grid grid-cols-2 gap-2 text-xs tabular-nums text-slate-600">
                          {ALL_SUBJECT_IDS.map((subId) => (
                            <div key={subId}>
                              {SUBJECTS[subId].name}: معتمد{' '}
                              <strong className="text-slate-900">
                                {toArabicDigits(rep.subjectApprovedCounts[subId])}
                              </strong>{' '}
                              · معلق{' '}
                              <strong className="text-amber-700">
                                {toArabicDigits(rep.subjectPendingCounts[subId])}
                              </strong>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: AUDIT & REVIEW LOG */}
            {activeTab === 'audit' && (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-slate-100 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  تعرض هذه القائمة سجل المراجعات والاعتمادات المخزن على مستندات{' '}
                  <span className="font-mono">submissions</span> في Firestore
                  مباشرة، بالإضافة إلى قرارات الخادم المؤكدة في هذه الجلسة. (تبقى
                  مجموعة <span className="font-mono">auditLogs</span> الخادمية
                  مقفلة للقراءة من المتصفح وفق <span className="font-mono">firestore.rules</span>).
                </div>

                {sessionReviewEvents.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                    <h2 className="text-sm font-extrabold text-slate-900">
                      قرارات الخادم المؤكدة في هذه الجلسة (
                      {toArabicDigits(sessionReviewEvents.length)})
                    </h2>
                    <div className="divide-y divide-slate-100 text-xs">
                      {sessionReviewEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="py-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-bold text-slate-900">
                              {ev.studentName} (#{ev.studentId})
                            </span>
                            {' · '}
                            <span>{CLASSROOMS[ev.classroomId].name}</span>
                            {' · '}
                            <span>
                              {SUBJECTS[ev.subjectId].name} · اليوم{' '}
                              {toArabicDigits(ev.day)}
                            </span>
                            {' · '}
                            <span
                              className={
                                ev.decision === 'approve' ||
                                ev.decision === 'mastered'
                                  ? 'text-emerald-700 font-bold'
                                  : ev.decision === 'needs_practice'
                                  ? 'text-sky-700 font-bold'
                                  : ev.decision === 're_record'
                                  ? 'text-rose-700 font-bold'
                                  : 'text-amber-700 font-bold'
                              }
                            >
                              {getSupervisorDecisionLabel(ev.decision)}
                            </span>
                            {ev.teacherNote ? ` · ${ev.teacherNote}` : ''}
                          </div>
                          <div className="text-slate-500 tabular-nums">
                            {ev.reviewedBy} ·{' '}
                            {ev.subjectId === 'spelling'
                              ? 'تقييم التهجي'
                              : ev.starsAwarded > 0
                              ? `+${toArabicDigits(ev.starsAwarded)} نجمة اعتماد`
                              : 'دون تكرار نجوم'}
                            {' · '}
                            {formatShortTime(ev.timestamp)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center gap-3">
                  <select
                    value={auditClassroomFilter}
                    onChange={(e) =>
                      setAuditClassroomFilter(
                        e.target.value as ClassroomId | 'all'
                      )
                    }
                    aria-label="تصفية السجل حسب الفصل"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">كل الفصول</option>
                    {CLASSROOM_LIST.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={auditSubjectFilter}
                    onChange={(e) =>
                      setAuditSubjectFilter(e.target.value as SubjectId | 'all')
                    }
                    aria-label="تصفية السجل حسب المادة"
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-bold bg-white"
                  >
                    <option value="all">كل المواد</option>
                    {SUBJECT_LIST.map((sub) => (
                      <option key={sub.id} value={sub.id}>
                        {sub.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  {auditHistory.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      لا توجد تسليمات أو مراجعات مطابقة للتصفية الحالية.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                      {auditHistory.map((item) => (
                        <div
                          key={item.id}
                          className="p-4 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="space-y-1">
                            <div className="font-bold text-slate-900">
                              {item.studentName} (#{item.studentId}) ·{' '}
                              {CLASSROOMS[item.classroomId].name} ·{' '}
                              {SUBJECTS[item.subjectId].name} · اليوم{' '}
                              {toArabicDigits(item.day)}
                            </div>
                            <div className="text-xs text-slate-600 flex flex-wrap items-center gap-2">
                              <span
                                className={
                                  item.status === 'teacher_approved' ||
                                  item.status === 'auto_approved'
                                    ? 'text-emerald-700 font-bold'
                                    : item.status === 'needs_practice'
                                    ? 'text-sky-700 font-bold'
                                    : item.status === 're_record_requested'
                                    ? 'text-rose-700 font-bold'
                                    : 'text-amber-700 font-bold'
                                }
                              >
                                {getStatusLabel(item.status)}
                              </span>
                              {item.reviewedBy && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    المراجع: {item.reviewedBy} (
                                    {item.reviewedByRole === 'supervisor'
                                      ? 'المشرفة'
                                      : 'معلمة'}
                                    )
                                  </span>
                                </>
                              )}
                              {item.hasRecording && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>تسجيل صوتي مرفق</span>
                                </>
                              )}
                              <span aria-hidden="true">·</span>
                              <span>
                                {formatShortTime(
                                  item.reviewedAt ||
                                    item.updatedAt ||
                                    item.lastSubmittedAt
                                )}
                              </span>
                            </div>
                            {item.teacherNote && (
                              <div className="text-xs text-slate-700">
                                الملاحظة: {item.teacherNote}
                              </div>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 tabular-nums shrink-0">
                            {item.subjectId === 'spelling'
                              ? `المحاولات: ${toArabicDigits(item.attemptCount ?? 0)}`
                              : `المستوى: ${toArabicDigits(item.awardedTier)} / ٢`}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {detailStudent && (
        <StudentDetailModal
          student={detailStudent}
          visibleSubjects={ALL_SUBJECT_IDS}
          playbackState={playbackState}
          onClose={() => setDetailStudentId(null)}
        />
      )}

      {canCorrectStudentProfile && (
        <StudentProfileCorrectionModal
          isOpen={showProfileCorrectionModal}
          actor={supervisor}
          students={students}
          syncReady={syncReady}
          onConfirmUpdate={onUpdateStudentProfile}
          onClose={() => setShowProfileCorrectionModal(false)}
        />
      )}

      {canAccessVoiceTesting && (
        <VoiceTestingDrawer
          isOpen={showVoiceDrawer}
          actor={supervisor}
          onClose={() => setShowVoiceDrawer(false)}
        />
      )}
    </div>
  );
};
