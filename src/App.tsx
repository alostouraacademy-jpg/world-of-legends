/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Info, Loader2, X } from 'lucide-react';
import { LoginScreen } from './components/LoginScreen';
import { ClassroomHomeView } from './components/ClassroomHomeView';
import {
  DESIGN_PREVIEW_QUERY_PARAM,
  DESIGN_PREVIEW_QUERY_VALUE,
  hasStudentDesignPreviewQueryFlag,
  isStudentDesignPreviewAllowed,
  StudentDesignPreview,
} from './components/StudentDesignPreview';
import { SupervisorDashboard } from './components/SupervisorDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import { SUBJECTS } from './data/academyData';
import { usesThreeWayEvaluation } from './data/noorYoungLearnersDay1';
import {
  apiClient,
  ApiClientError,
  type AutoTaskSubmitResponse,
  type ManualTaskSubmitRequest,
  type ManualTaskSubmitResponse,
  type RecordingUploadResponse,
} from './services/apiClient';
import {
  authSessionService,
  type AuthenticatedSession,
  type AuthSessionState,
} from './services/authSessionService';
import { audioService } from './services/audioService';
import {
  type PendingLocalRecording,
  recordingService,
  type RecordingSubjectId,
} from './services/recordingService';
import { staffFirestoreService } from './services/staffFirestoreService';
import {
  DEFAULT_ACADEMY_ACCESS_SETTINGS,
  academySettingsService,
  isAcademyDayOpen,
  type AcademyAccessSettings,
} from './services/academySettingsService';
import {
  inspectLegacyLocalStudentConflict,
  studentFirestoreService,
} from './services/studentFirestoreService';
import {
  AvatarConfig,
  EnglishAutoAnswerPayload,
  MathAutoAnswerPayload,
  SpellingReviewDecision,
  StaffSessionReviewEvent,
  StudentRecord,
  SubjectId,
  TeacherUserSummary,
} from './types/academy';

type NoorSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'noor' }
>['submission'];
type QuranSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'quran' }
>['submission'];
type SpellingSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'spelling' }
>['submission'];
type EnglishSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'english' }
>['submission'];

function isApiClientError(err: unknown): err is ApiClientError {
  return (
    err instanceof ApiClientError ||
    (err instanceof Error &&
      err.name === 'ApiClientError' &&
      'status' in err &&
      typeof (err as { status: unknown }).status === 'number')
  );
}

export default function App() {
  const [authState, setAuthState] = useState<AuthSessionState>({ status: 'loading' });
  const [activeStudent, setActiveStudent] = useState<StudentRecord | null>(null);
  const [studentSyncReady, setStudentSyncReady] = useState(false);
  const [legacyConflictMessage, setLegacyConflictMessage] = useState<string | null>(
    null
  );
  const [staffStudents, setStaffStudents] = useState<StudentRecord[]>([]);
  const [staffTeachers, setStaffTeachers] = useState<TeacherUserSummary[]>([]);
  const [staffSyncReady, setStaffSyncReady] = useState(false);
  const [staffSyncError, setStaffSyncError] = useState<string | null>(null);
  const [sessionReviewEvents, setSessionReviewEvents] = useState<
    StaffSessionReviewEvent[]
  >([]);
  const [academySettings, setAcademySettings] =
    useState<AcademyAccessSettings>(() => ({
      ...DEFAULT_ACADEMY_ACCESS_SETTINGS,
      openedDays: [],
    }));
  const [academySettingsLoaded, setAcademySettingsLoaded] = useState(false);
  const [academySettingsError, setAcademySettingsError] = useState<string | null>(
    null
  );
  const [academySettingsRetrySeq, setAcademySettingsRetrySeq] = useState(0);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const conflictCheckedStudentIdRef = useRef<string | null>(null);
  const autoSubmitInFlightRef = useRef<
    Map<string, Promise<AutoTaskSubmitResponse>>
  >(new Map());
  const designPreviewAllowed = isStudentDesignPreviewAllowed();
  const [designPreviewOpen, setDesignPreviewOpen] = useState<boolean>(
    () => designPreviewAllowed && hasStudentDesignPreviewQueryFlag()
  );

  const syncDesignPreviewUrl = useCallback((enabled: boolean) => {
    if (typeof window === 'undefined' || !window.history) return;
    try {
      const url = new URL(window.location.href);
      if (enabled) {
        url.searchParams.set(
          DESIGN_PREVIEW_QUERY_PARAM,
          DESIGN_PREVIEW_QUERY_VALUE
        );
      } else {
        url.searchParams.delete(DESIGN_PREVIEW_QUERY_PARAM);
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors safely
    }
  }, []);

  const handleOpenDesignPreview = useCallback(() => {
    if (!isStudentDesignPreviewAllowed()) return;
    syncDesignPreviewUrl(true);
    setDesignPreviewOpen(true);
  }, [syncDesignPreviewUrl]);

  const handleExitDesignPreview = useCallback(() => {
    syncDesignPreviewUrl(false);
    setDesignPreviewOpen(false);
  }, [syncDesignPreviewUrl]);

  const resetStaffDashboardState = useCallback(() => {
    setStaffStudents([]);
    setStaffTeachers([]);
    setStaffSyncReady(false);
    setStaffSyncError(null);
    setSessionReviewEvents([]);
  }, []);

  const applyAuthenticatedSession = useCallback(
    (session: AuthenticatedSession) => {
      setStorageWarning(null);
      setAuthState({ status: 'authenticated', session });
      if (session.role === 'student') {
        resetStaffDashboardState();
        setStudentSyncReady(false);
        setActiveStudent((prev) =>
          prev && prev.id === session.student.id ? prev : session.student
        );
      } else {
        setActiveStudent(null);
        setStudentSyncReady(false);
        setLegacyConflictMessage(null);
        conflictCheckedStudentIdRef.current = null;
        resetStaffDashboardState();
      }
    },
    [resetStaffDashboardState]
  );

  useEffect(() => {
    audioService.installInteractionUnlock();
    const unsubscribe = authSessionService.subscribeToAuthSession((nextState) => {
      if (nextState.status === 'authenticated') {
        applyAuthenticatedSession(nextState.session);
      } else {
        // Clear any previous user's in-memory data & audio session resources on logout or auth error
        recordingService.clearSessionResources();
        audioService.stopAll();
        setActiveStudent(null);
        setStudentSyncReady(false);
        setLegacyConflictMessage(null);
        conflictCheckedStudentIdRef.current = null;
        setAcademySettings({ ...DEFAULT_ACADEMY_ACCESS_SETTINGS, openedDays: [] });
        setAcademySettingsLoaded(false);
        setAcademySettingsError(null);
        resetStaffDashboardState();
        setAuthState(nextState);
      }
    });
    return () => {
      unsubscribe();
    };
  }, [applyAuthenticatedSession, resetStaffDashboardState]);

  const forceInvalidSessionLogout = useCallback(
    async (reason: string) => {
      recordingService.clearSessionResources();
      audioService.stopAll();
      setActiveStudent(null);
      setStudentSyncReady(false);
      setLegacyConflictMessage(null);
      conflictCheckedStudentIdRef.current = null;
      setAcademySettings({ ...DEFAULT_ACADEMY_ACCESS_SETTINGS, openedDays: [] });
      setAcademySettingsLoaded(false);
      setAcademySettingsError(null);
      resetStaffDashboardState();
      setStorageWarning(null);
      setAuthState({ status: 'unauthenticated', error: reason });
      try {
        await authSessionService.logoutSession();
      } catch {
        // Ignore logout network error after clearing client state
      }
    },
    [resetStaffDashboardState]
  );

  const activeStudentSessionUid =
    authState.status === 'authenticated' && authState.session.role === 'student'
      ? authState.session.uid
      : null;
  const activeStudentSessionId =
    authState.status === 'authenticated' && authState.session.role === 'student'
      ? authState.session.student.id
      : null;

  useEffect(() => {
    if (!activeStudentSessionUid || !activeStudentSessionId) {
      return;
    }

    const unsubscribe = studentFirestoreService.subscribeToStudentProgress({
      uid: activeStudentSessionUid,
      studentId: activeStudentSessionId,
      onData: (firestoreStudent) => {
        setActiveStudent(firestoreStudent);
        setStudentSyncReady(true);

        if (conflictCheckedStudentIdRef.current !== firestoreStudent.id) {
          conflictCheckedStudentIdRef.current = firestoreStudent.id;
          const report = inspectLegacyLocalStudentConflict(
            firestoreStudent.id,
            firestoreStudent
          );
          if (report?.hasConflict) {
            setLegacyConflictMessage(report.message);
          }
        }
      },
      onError: (fsError) => {
        if (
          fsError.code === 'PERMISSION_DENIED' ||
          fsError.code === 'STUDENT_OWNERSHIP_MISMATCH' ||
          fsError.code === 'STUDENT_NOT_FOUND'
        ) {
          void forceInvalidSessionLogout(fsError.message);
          return;
        }
        setStorageWarning(fsError.message);
        setStudentSyncReady(true);
      },
    });

    return () => {
      unsubscribe();
    };
  }, [activeStudentSessionUid, activeStudentSessionId, forceInvalidSessionLogout]);

  const activeStaffSession =
    authState.status === 'authenticated' &&
    (authState.session.role === 'teacher' ||
      authState.session.role === 'supervisor')
      ? authState.session.staff
      : null;

  useEffect(() => {
    if (!activeStaffSession) {
      return;
    }

    setStaffSyncReady(false);
    setStaffSyncError(null);

    const handleStaffData = (snapshot: {
      students: StudentRecord[];
      teachers: TeacherUserSummary[];
    }) => {
      setStaffStudents(snapshot.students);
      setStaffTeachers(snapshot.teachers);
      setStaffSyncReady(true);
      setStaffSyncError(null);
    };

    const handleStaffError = (fsError: { code: string; message: string }) => {
      if (
        fsError.code === 'PERMISSION_DENIED' ||
        fsError.code === 'TEACHER_SCOPE_EMPTY' ||
        fsError.code === 'INVALID_ROLE'
      ) {
        void forceInvalidSessionLogout(fsError.message);
        return;
      }
      setStaffSyncError(fsError.message);
      setStaffSyncReady(true);
    };

    const unsubscribe =
      activeStaffSession.role === 'supervisor'
        ? staffFirestoreService.subscribeToSupervisorDashboard({
            staff: activeStaffSession,
            onData: handleStaffData,
            onError: handleStaffError,
          })
        : staffFirestoreService.subscribeToTeacherDashboard({
            staff: activeStaffSession,
            onData: handleStaffData,
            onError: handleStaffError,
          });

    return () => {
      unsubscribe();
    };
  }, [activeStaffSession, forceInvalidSessionLogout]);

  const isAuthenticatedUser = authState.status === 'authenticated';
  const authenticatedUid =
    authState.status === 'authenticated' ? authState.session.uid : null;

  useEffect(() => {
    if (!isAuthenticatedUser || !authenticatedUid) {
      return;
    }

    setAcademySettingsLoaded(false);
    setAcademySettingsError(null);

    const unsubscribe = academySettingsService.subscribeToAcademyAccessSettings({
      onData: (nextSettings) => {
        setAcademySettings(nextSettings);
        setAcademySettingsLoaded(true);
        setAcademySettingsError(null);
      },
      onError: (message) => {
        // Enforce safe closed default (openedDays = []) and expose explicit error + retry
        setAcademySettings({ ...DEFAULT_ACADEMY_ACCESS_SETTINGS, openedDays: [] });
        setAcademySettingsLoaded(false);
        setAcademySettingsError(
          message ||
            'تعذر تحميل حالة فتح الأيام الدراسية من السحابة. يرجى إعادة المحاولة.'
        );
      },
    });

    return () => {
      unsubscribe();
    };
  }, [isAuthenticatedUser, authenticatedUid, academySettingsRetrySeq]);

  const handleRetryAcademySettings = useCallback(() => {
    setAcademySettings({ ...DEFAULT_ACADEMY_ACCESS_SETTINGS, openedDays: [] });
    setAcademySettingsLoaded(false);
    setAcademySettingsError(null);
    setAcademySettingsRetrySeq((prev) => prev + 1);
  }, []);

  const handleLogout = useCallback(async () => {
    // Clear session, playback & temporary recording blobs without deleting saved child progress
    recordingService.clearSessionResources();
    audioService.stopAll();
    setActiveStudent(null);
    setStudentSyncReady(false);
    setLegacyConflictMessage(null);
    conflictCheckedStudentIdRef.current = null;
    setAcademySettings({ ...DEFAULT_ACADEMY_ACCESS_SETTINGS, openedDays: [] });
    setAcademySettingsLoaded(false);
    setAcademySettingsError(null);
    resetStaffDashboardState();
    setStorageWarning(null);
    setAuthState({ status: 'unauthenticated' });
    try {
      await authSessionService.logoutSession();
    } catch {
      setStorageWarning('تم مسح الجلسة محليًا، تعذر إبلاغ الخادم بتسجيل الخروج.');
    }
  }, [resetStaffDashboardState]);

  const handleStudentUpdateAvatar = useCallback(
    async (avatar: AvatarConfig) => {
      if (authState.status !== 'authenticated' || authState.session.role !== 'student') {
        return;
      }
      const studentId = authState.session.student.id;
      const previousAvatar = activeStudent?.avatar;

      // Optimistically update ONLY avatar (client-permitted field)
      setActiveStudent((prev) => (prev ? { ...prev, avatar } : prev));
      try {
        const savedAvatar = await studentFirestoreService.updateStudentAvatar(
          studentId,
          avatar
        );
        setActiveStudent((prev) =>
          prev && prev.id === studentId ? { ...prev, avatar: savedAvatar } : prev
        );
      } catch (err) {
        if (previousAvatar) {
          setActiveStudent((prev) =>
            prev && prev.id === studentId ? { ...prev, avatar: previousAvatar } : prev
          );
        }
        setStorageWarning(
          err instanceof Error && err.message
            ? err.message
            : 'تعذر حفظ مظهر الشخصية في Firestore.'
        );
      }
    },
    [authState, activeStudent?.avatar]
  );

  const handleStudentSelectDay = useCallback(
    async (day: number) => {
      if (authState.status !== 'authenticated' || authState.session.role !== 'student') {
        return;
      }
      const clamped = Math.max(1, Math.min(10, Math.round(day)));
      // Strictly reject switching to any day not confirmed open in academySettings/academy.openedDays
      if (
        !academySettingsLoaded ||
        Boolean(academySettingsError) ||
        !isAcademyDayOpen(clamped, academySettings)
      ) {
        return;
      }
      const studentId = authState.session.student.id;
      const previousDay = activeStudent?.currentDay;

      // Optimistically update ONLY currentDay (client-permitted field)
      setActiveStudent((prev) => (prev ? { ...prev, currentDay: clamped } : prev));
      try {
        const savedDay = await studentFirestoreService.updateStudentCurrentDay(
          studentId,
          clamped
        );
        setActiveStudent((prev) =>
          prev && prev.id === studentId ? { ...prev, currentDay: savedDay } : prev
        );
      } catch (err) {
        if (typeof previousDay === 'number') {
          setActiveStudent((prev) =>
            prev && prev.id === studentId ? { ...prev, currentDay: previousDay } : prev
          );
        }
        setStorageWarning(
          err instanceof Error && err.message
            ? err.message
            : 'تعذر حفظ اليوم المختار في Firestore.'
        );
      }
    },
    [
      authState,
      activeStudent?.currentDay,
      academySettings,
      academySettingsLoaded,
      academySettingsError,
    ]
  );

  const handleStudentSubmitAutoTask = useCallback(
    async (
      subjectId: 'english' | 'math',
      answer: EnglishAutoAnswerPayload | MathAutoAnswerPayload,
      dayOverride?: number
    ): Promise<AutoTaskSubmitResponse> => {
      if (authState.status !== 'authenticated' || authState.session.role !== 'student') {
        throw new Error('يجب تسجيل الدخول بحساب الطالب لإرسال الواجب.');
      }

      const currentStudent =
        activeStudent && activeStudent.id === authState.session.student.id
          ? activeStudent
          : authState.session.student;
      const targetDay =
        typeof dayOverride === 'number' && Number.isInteger(dayOverride)
          ? Math.max(1, Math.min(10, dayOverride))
          : currentStudent.currentDay;
      if (
        !academySettingsLoaded ||
        Boolean(academySettingsError) ||
        !isAcademyDayOpen(targetDay, academySettings)
      ) {
        throw new Error(`اليوم ${targetDay} مغلق حاليًا في الأكاديمية.`);
      }
      const flightKey = `${currentStudent.id}:${targetDay}:${subjectId}`;

      // Deduplicate concurrent identical submissions (e.g., double-tap) without blocking retries after errors
      const existingInFlight = autoSubmitInFlightRef.current.get(flightKey);
      if (existingInFlight) {
        return existingInFlight;
      }

      const runSubmission = (async (): Promise<AutoTaskSubmitResponse> => {
        try {
          const payload =
            subjectId === 'english'
              ? {
                  day: targetDay,
                  subjectId: 'english' as const,
                  answer: answer as EnglishAutoAnswerPayload,
                }
              : {
                  day: targetDay,
                  subjectId: 'math' as const,
                  answer: answer as MathAutoAnswerPayload,
                };

          const res = await apiClient.submitAutoGradedTask(payload);

          // Apply ONLY authoritative server values while onSnapshot keeps Firestore synchronized
          const isAuthoritativelyApproved =
            res.approved === true &&
            (res.status === 'auto_approved' || res.status === 'teacher_approved');

          if (res.approved === true && !isAuthoritativelyApproved) {
            throw new Error(
              'لم يُؤكَّد اعتماد الإجابات وحفظها من الخادم. يرجى المحاولة مرة أخرى.'
            );
          }

          if (isAuthoritativelyApproved) {
            const approvedStatus = res.status as
              | 'auto_approved'
              | 'teacher_approved';
            setActiveStudent((prev) => {
              if (!prev || prev.id !== currentStudent.id) return prev;
              const prevDay = prev.days[targetDay];
              const prevTask = prevDay[subjectId];
              return {
                ...prev,
                stars: typeof res.totalStars === 'number' ? res.totalStars : prev.stars,
                badges: Array.isArray(res.badges) ? res.badges : prev.badges,
                days: {
                  ...prev.days,
                  [targetDay]: {
                    ...prevDay,
                    [subjectId]: {
                      ...prevTask,
                      status: approvedStatus,
                      score: res.score,
                      awardedTier: 2,
                      updatedAt: new Date().toISOString(),
                    },
                  },
                },
              };
            });
          }

          return res;
        } catch (err) {
          if (isApiClientError(err)) {
            if (err.status === 401) {
              await forceInvalidSessionLogout(err.message);
            } else if (err.status === 403) {
              setStorageWarning(err.message);
            }
          }
          throw err;
        } finally {
          autoSubmitInFlightRef.current.delete(flightKey);
        }
      })();

      autoSubmitInFlightRef.current.set(flightKey, runSubmission);
      return runSubmission;
    },
    [
      authState,
      activeStudent,
      forceInvalidSessionLogout,
      academySettings,
      academySettingsLoaded,
      academySettingsError,
    ]
  );

  const handleStudentSubmitManualTask = useCallback(
    async (
      subjectId: 'noor' | 'quran' | 'spelling' | 'english',
      submission:
        | NoorSubmissionPayload
        | QuranSubmissionPayload
        | SpellingSubmissionPayload
        | EnglishSubmissionPayload,
      dayOverride?: number
    ): Promise<ManualTaskSubmitResponse> => {
      if (authState.status !== 'authenticated' || authState.session.role !== 'student') {
        throw new Error('يجب تسجيل الدخول بحساب الطالب لإرسال الواجب.');
      }

      const currentStudent =
        activeStudent && activeStudent.id === authState.session.student.id
          ? activeStudent
          : authState.session.student;
      const targetDay =
        typeof dayOverride === 'number' && Number.isInteger(dayOverride)
          ? Math.max(1, Math.min(10, dayOverride))
          : currentStudent.currentDay;
      if (
        !academySettingsLoaded ||
        Boolean(academySettingsError) ||
        !isAcademyDayOpen(targetDay, academySettings)
      ) {
        throw new Error(`اليوم ${targetDay} مغلق حاليًا في الأكاديمية.`);
      }

      try {
        const payload =
          subjectId === 'noor'
            ? {
                day: targetDay,
                subjectId: 'noor' as const,
                submission: submission as NoorSubmissionPayload,
              }
            : subjectId === 'quran'
            ? {
                day: targetDay,
                subjectId: 'quran' as const,
                submission: submission as QuranSubmissionPayload,
              }
            : subjectId === 'english'
            ? {
                day: targetDay,
                subjectId: 'english' as const,
                submission: submission as EnglishSubmissionPayload,
              }
            : {
                day: targetDay,
                subjectId: 'spelling' as const,
                submission: submission as SpellingSubmissionPayload,
              };

        const res = await apiClient.submitManualTask(payload);

        // Apply ONLY authoritative server values (pending_review, never teacher_approved)
        if (res.submitted) {
          const nowIso = new Date().toISOString();
          setActiveStudent((prev) => {
            if (!prev || prev.id !== currentStudent.id) return prev;
            const prevDay = prev.days[targetDay];
            const prevTask = prevDay[subjectId];
            const isThreeWayTarget = usesThreeWayEvaluation(
              subjectId,
              prev.classroomId,
              targetDay
            );
            let nextAttempts = prevTask.attempts;
            if (isThreeWayTarget && Array.isArray(prevTask.attempts) && prevTask.attempts.length > 0) {
              nextAttempts = [...prevTask.attempts];
              const lastIdx = nextAttempts.length - 1;
              nextAttempts[lastIdx] = {
                ...nextAttempts[lastIdx],
                submittedAt: nowIso,
              };
            }
            return {
              ...prev,
              stars: typeof res.totalStars === 'number' ? res.totalStars : prev.stars,
              days: {
                ...prev.days,
                [targetDay]: {
                  ...prevDay,
                  [subjectId]: {
                    ...prevTask,
                    status: res.status,
                    awardedTier: res.awardedTier,
                    masteryVerified: res.masteryVerified,
                    submissionRewardNote: res.rewardMeaning,
                    ...(isThreeWayTarget
                      ? {
                          spellingLocked: res.spellingLocked ?? true,
                          spellingEvaluation: undefined,
                          reviewDecision: undefined,
                          teacherNote: '',
                          attempts: nextAttempts,
                          lastSubmittedAt: nowIso,
                        }
                      : {}),
                    updatedAt: nowIso,
                  },
                },
              },
            };
          });
        }

        return res;
      } catch (err) {
        if (isApiClientError(err)) {
          if (err.status === 401) {
            await forceInvalidSessionLogout(err.message);
          } else if (err.status === 403) {
            setStorageWarning(err.message);
          }
        }
        throw err;
      }
    },
    [
      authState,
      activeStudent,
      forceInvalidSessionLogout,
      academySettings,
      academySettingsLoaded,
      academySettingsError,
    ]
  );

  const handleStudentUploadRecording = useCallback(
    async (
      subjectId: RecordingSubjectId,
      pending: PendingLocalRecording
    ): Promise<RecordingUploadResponse> => {
      if (authState.status !== 'authenticated' || authState.session.role !== 'student') {
        throw new Error('يجب تسجيل الدخول بحساب الطالب لرفع التسجيل الصوتي.');
      }

      const sessionUid = authState.session.uid;
      const currentStudent =
        activeStudent && activeStudent.id === authState.session.student.id
          ? activeStudent
          : authState.session.student;
      const targetDay = pending.day;
      if (
        !academySettingsLoaded ||
        Boolean(academySettingsError) ||
        !isAcademyDayOpen(targetDay, academySettings)
      ) {
        throw new Error(`اليوم ${targetDay} مغلق حاليًا في الأكاديمية.`);
      }

      try {
        const res = await recordingService.uploadPendingRecording({
          studentId: currentStudent.id,
          classroomId: currentStudent.classroomId,
          day: targetDay,
          subjectId,
          pending,
          confirmMetadataSaved: async (sha256) => {
            const verified =
              await studentFirestoreService.confirmRecordingMetadataSaved({
                uid: sessionUid,
                studentId: currentStudent.id,
                day: targetDay,
                subjectId,
                expectedSha256: sha256,
              });
            return Boolean(verified && verified.hasRecording);
          },
        });

        if (res.uploaded && res.recording?.hasRecording) {
          setActiveStudent((prev) => {
            if (!prev || prev.id !== currentStudent.id) return prev;
            const prevDay = prev.days[targetDay];
            const prevTask = prevDay[subjectId];
            const isThreeWayTarget = usesThreeWayEvaluation(
              subjectId,
              prev.classroomId,
              targetDay
            );
            let nextAttempts = prevTask.attempts;
            let nextLastAttemptNumber = prevTask.lastAttemptNumber;
            if (isThreeWayTarget && !res.deduplicated) {
              const existing = Array.isArray(prevTask.attempts)
                ? prevTask.attempts
                : [];
              const alreadyHas = existing.some(
                (a) => a.sha256 === res.recording.sha256 && a.uploadedAt === res.recording.uploadedAt
              );
              if (!alreadyHas) {
                const attemptNum = existing.length + 1;
                nextAttempts = [
                  ...existing,
                  {
                    attemptNumber: attemptNum,
                    bucket: res.recording.bucket,
                    mimeType: res.recording.mimeType,
                    sizeBytes: res.recording.sizeBytes,
                    durationSec: res.recording.durationSec,
                    sha256: res.recording.sha256,
                    uploadedAt: res.recording.uploadedAt,
                  },
                ];
                nextLastAttemptNumber = attemptNum;
              }
            }
            return {
              ...prev,
              days: {
                ...prev.days,
                [targetDay]: {
                  ...prevDay,
                  [subjectId]: {
                    ...prevTask,
                    recording: res.recording,
                    ...(isThreeWayTarget
                      ? {
                          spellingLocked: false,
                          attempts: nextAttempts,
                          lastAttemptNumber: nextLastAttemptNumber,
                        }
                      : {}),
                    updatedAt: new Date().toISOString(),
                  },
                },
              },
            };
          });
        }

        return res;
      } catch (err) {
        if (isApiClientError(err)) {
          if (err.status === 401) {
            await forceInvalidSessionLogout(err.message);
          } else if (err.status === 403) {
            setStorageWarning(err.message);
          }
        }
        throw err;
      }
    },
    [
      authState,
      activeStudent,
      forceInvalidSessionLogout,
      academySettings,
      academySettingsLoaded,
      academySettingsError,
    ]
  );

  const handleStaffReviewTask = useCallback(
    async (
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
    ): Promise<void> => {
      if (
        authState.status !== 'authenticated' ||
        authState.session.role === 'student'
      ) {
        throw new Error('المراجعة متاحة للمعلمات والمشرفة العامة فقط.');
      }

      const actor = authState.session.staff;

      try {
        const res = await staffFirestoreService.reviewTask({
          actor,
          student,
          day,
          subjectId,
          decision,
          teacherNote: note,
          attemptNumber,
        });

        const reviewedTimestamp = new Date().toISOString();
        const noteTimestamp = res.noteUpdatedAt || reviewedTimestamp;
        const noteAuthor = res.noteUpdatedBy || res.reviewedBy || actor.name;

        // Update in-memory list strictly from authoritative server response while onSnapshot stays live
        setStaffStudents((prev) =>
          prev.map((s) => {
            if (s.id !== student.id) return s;
            const prevDay = s.days[day];
            const prevTask = prevDay[subjectId];
            if (decision === 'save_note') {
              const targetAttempt =
                res.noteAttemptNumber ??
                attemptNumber ??
                prevTask.lastAttemptNumber ??
                (Array.isArray(prevTask.attempts) && prevTask.attempts.length > 0
                  ? prevTask.attempts[prevTask.attempts.length - 1].attemptNumber
                  : 1);
              let nextAttempts = prevTask.attempts;
              if (
                Array.isArray(prevTask.attempts) &&
                prevTask.attempts.length > 0
              ) {
                nextAttempts = prevTask.attempts.map((att, idx) => {
                  const isMatch =
                    att.attemptNumber === targetAttempt ||
                    (!prevTask.attempts?.some(
                      (a) => a.attemptNumber === targetAttempt
                    ) &&
                      idx === (prevTask.attempts?.length ?? 1) - 1);
                  if (!isMatch) return att;
                  return {
                    ...att,
                    teacherNote: res.teacherNote,
                    noteUpdatedAt: noteTimestamp,
                    noteUpdatedBy: noteAuthor,
                  };
                });
              }
              return {
                ...s,
                days: {
                  ...s.days,
                  [day]: {
                    ...prevDay,
                    [subjectId]: {
                      ...prevTask,
                      attempts: nextAttempts,
                      teacherNote: res.teacherNote,
                      noteUpdatedAt: noteTimestamp,
                      noteUpdatedBy: noteAuthor,
                      noteAttemptNumber: targetAttempt,
                      updatedAt: noteTimestamp,
                    },
                  },
                },
              };
            }

            const isThreeWayTarget = usesThreeWayEvaluation(
              subjectId,
              s.classroomId,
              day
            );
            let nextAttempts = prevTask.attempts;
            let nextReviewHistory = prevTask.reviewHistory;
            if (isThreeWayTarget && res.spellingEvaluation) {
              const attemptNum =
                prevTask.lastAttemptNumber ??
                (Array.isArray(prevTask.attempts) && prevTask.attempts.length > 0
                  ? prevTask.attempts[prevTask.attempts.length - 1].attemptNumber
                  : 1);
              if (Array.isArray(prevTask.attempts) && prevTask.attempts.length > 0) {
                nextAttempts = [...prevTask.attempts];
                const lastIdx = nextAttempts.length - 1;
                nextAttempts[lastIdx] = {
                  ...nextAttempts[lastIdx],
                  evaluation: res.spellingEvaluation,
                  teacherNote: res.teacherNote,
                  noteUpdatedAt: noteTimestamp,
                  noteUpdatedBy: noteAuthor,
                  reviewedBy: res.reviewedBy,
                  reviewedByStaffId: actor.id,
                  reviewedByRole: actor.role,
                  reviewedAt: reviewedTimestamp,
                };
              }
              const hist = Array.isArray(prevTask.reviewHistory)
                ? [...prevTask.reviewHistory]
                : [];
              const lastHistEntry =
                hist.length > 0 ? hist[hist.length - 1] : undefined;
              const lastHistNote =
                typeof lastHistEntry?.teacherNote === 'string'
                  ? lastHistEntry.teacherNote
                  : '';
              const prevTaskNote =
                typeof prevTask.teacherNote === 'string' ? prevTask.teacherNote : '';
              const isDuplicateOptimisticReview =
                prevTask.status === res.status &&
                prevTask.spellingEvaluation === res.spellingEvaluation &&
                prevTaskNote === res.teacherNote &&
                Boolean(lastHistEntry) &&
                lastHistEntry?.attemptNumber === attemptNum &&
                lastHistEntry?.decision === res.spellingEvaluation &&
                lastHistNote === res.teacherNote;
              if (!isDuplicateOptimisticReview) {
                hist.push({
                  attemptNumber: attemptNum,
                  decision: res.spellingEvaluation,
                  status: res.status,
                  teacherNote: res.teacherNote,
                  reviewedBy: res.reviewedBy,
                  reviewedByStaffId: actor.id,
                  reviewedByRole: actor.role,
                  reviewedAt: reviewedTimestamp,
                });
              }
              nextReviewHistory = hist;
            }
            return {
              ...s,
              stars: typeof res.totalStars === 'number' ? res.totalStars : s.stars,
              badges: Array.isArray(res.badges) ? res.badges : s.badges,
              days: {
                ...s.days,
                [day]: {
                  ...prevDay,
                  [subjectId]: {
                    ...prevTask,
                    status: res.status,
                    awardedTier: res.awardedTier,
                    masteryVerified: res.masteryVerified,
                    reviewDecision: res.decision,
                    spellingEvaluation: isThreeWayTarget
                      ? res.spellingEvaluation
                      : prevTask.spellingEvaluation,
                    spellingLocked: isThreeWayTarget
                      ? res.spellingLocked
                      : prevTask.spellingLocked,
                    attempts: nextAttempts,
                    reviewHistory: nextReviewHistory,
                    reviewedBy: res.reviewedBy,
                    reviewedByRole: actor.role,
                    reviewedByStaffId: actor.id,
                    reviewedAt: reviewedTimestamp,
                    teacherNote: res.teacherNote,
                    noteUpdatedAt: noteTimestamp,
                    noteUpdatedBy: noteAuthor,
                    noteAttemptNumber: res.noteAttemptNumber ?? prevTask.noteAttemptNumber,
                    updatedAt: reviewedTimestamp,
                  },
                },
              },
            };
          })
        );

        setSessionReviewEvents((prev) => [
          {
            id: `${student.id}_${day}_${subjectId}_${Date.now()}`,
            studentId: student.id,
            studentName: student.name,
            classroomId: student.classroomId,
            day,
            subjectId: subjectId as 'quran' | 'noor' | 'spelling' | 'english',
            decision: res.decision,
            status: res.status,
            starsAwarded: res.starsAwarded,
            totalStars: res.totalStars,
            reviewedBy: noteAuthor,
            reviewedByRole: actor.role,
            teacherNote: res.teacherNote,
            ...(res.noteAttemptNumber !== undefined
              ? { noteAttemptNumber: res.noteAttemptNumber }
              : {}),
            alreadyApproved: res.alreadyApproved,
            timestamp: reviewedTimestamp,
          },
          ...prev,
        ]);
      } catch (err) {
        if (isApiClientError(err)) {
          if (err.status === 401) {
            await forceInvalidSessionLogout(err.message);
          } else if (err.status === 403) {
            setStorageWarning(err.message);
          }
        }
        throw err;
      }
    },
    [authState, forceInvalidSessionLogout]
  );

  const handleSupervisorSyncTeacherClaims = useCallback(
    async (staffId: string) => {
      if (
        authState.status !== 'authenticated' ||
        authState.session.role !== 'supervisor'
      ) {
        throw new Error('مزامنة صلاحيات المعلمات متاحة للمشرفة العامة فقط.');
      }

      try {
        return await apiClient.syncTeacherClaims({ staffId });
      } catch (err) {
        if (isApiClientError(err)) {
          if (err.status === 401) {
            await forceInvalidSessionLogout(err.message);
          } else if (err.status === 403) {
            setStorageWarning(err.message);
          }
        }
        throw err;
      }
    },
    [authState, forceInvalidSessionLogout]
  );

  const warningBanner = storageWarning ? (
    <div
      role="alert"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92vw] max-w-xl bg-rose-700 text-white border-2 border-rose-200 rounded-2xl px-4 py-3 shadow-2xl flex items-start justify-between gap-3"
    >
      <div className="flex items-start gap-2.5 text-sm font-bold leading-relaxed">
        <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
        <span>{storageWarning}</span>
      </div>
      <button
        type="button"
        onClick={() => setStorageWarning(null)}
        aria-label="إغلاق التنبيه"
        className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  ) : null;

  const conflictBanner = legacyConflictMessage ? (
    <div
      role="status"
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 w-[92vw] max-w-xl bg-amber-950 text-amber-50 border-2 border-amber-400 rounded-2xl px-4 py-3 shadow-2xl flex items-start justify-between gap-3"
    >
      <div className="flex items-start gap-2.5 text-xs sm:text-sm font-bold leading-relaxed">
        <Info className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
        <span>{legacyConflictMessage}</span>
      </div>
      <button
        type="button"
        onClick={() => setLegacyConflictMessage(null)}
        aria-label="إغلاق إشعار التزامن"
        className="p-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  ) : null;

  if (designPreviewAllowed && designPreviewOpen) {
    return <StudentDesignPreview onExitPreview={handleExitDesignPreview} />;
  }

  if (authState.status === 'loading') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-100 via-white to-amber-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl px-8 py-6 shadow-sm flex items-center gap-3 text-slate-800 font-bold">
          <Loader2 className="w-5 h-5 animate-spin text-amber-600" />
          <span>جارٍ التحقق من الجلسة...</span>
        </div>
      </div>
    );
  }

  if (authState.status !== 'authenticated') {
    return (
      <>
        {warningBanner}
        <LoginScreen
          configError={authState.status === 'config_error' ? authState.error : null}
          externalError={authState.status === 'unauthenticated' ? authState.error : null}
          onAuthenticated={applyAuthenticatedSession}
          onOpenDesignPreview={
            designPreviewAllowed ? handleOpenDesignPreview : undefined
          }
        />
      </>
    );
  }

  const { session } = authState;

  if (session.role === 'student') {
    if (!studentSyncReady) {
      return (
        <>
          {warningBanner}
          <div className="min-h-screen bg-gradient-to-b from-sky-100 via-white to-amber-50 flex items-center justify-center p-6">
            <div className="bg-white border border-slate-200 rounded-2xl px-8 py-6 shadow-sm flex items-center gap-3 text-slate-800 font-bold">
              <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
              <span>جارٍ مزامنة بيانات الطالب والواجبات من السحابة...</span>
            </div>
          </div>
        </>
      );
    }

    const studentToRender =
      activeStudent && activeStudent.id === session.student.id
        ? activeStudent
        : session.student;

    const safeStudentAcademySettings: AcademyAccessSettings =
      academySettingsLoaded && !academySettingsError
        ? academySettings
        : { ...DEFAULT_ACADEMY_ACCESS_SETTINGS, openedDays: [] };

    return (
      <>
        {warningBanner}
        {conflictBanner}
        <ClassroomHomeView
          key={session.uid}
          student={studentToRender}
          academySettings={safeStudentAcademySettings}
          academySettingsLoaded={academySettingsLoaded}
          academySettingsError={academySettingsError}
          onRetryAcademySettings={handleRetryAcademySettings}
          onUpdateAvatar={handleStudentUpdateAvatar}
          onSelectDay={handleStudentSelectDay}
          onSubmitAutoTask={handleStudentSubmitAutoTask}
          onSubmitManualTask={handleStudentSubmitManualTask}
          onUploadRecording={handleStudentUploadRecording}
          onLogout={handleLogout}
        />
      </>
    );
  }

  if (session.role === 'supervisor') {
    return (
      <>
        {warningBanner}
        <SupervisorDashboard
          key={session.uid}
          supervisor={session.staff}
          students={staffStudents}
          teachers={staffTeachers}
          syncReady={staffSyncReady}
          syncError={staffSyncError}
          sessionReviewEvents={sessionReviewEvents}
          academySettings={academySettings}
          onSyncTeacherClaims={handleSupervisorSyncTeacherClaims}
          onReviewTask={handleStaffReviewTask}
          onLogout={handleLogout}
        />
      </>
    );
  }

  const scopedForTeacher = staffStudents.filter((s) =>
    session.staff.classrooms.includes(s.classroomId)
  );

  return (
    <>
      {warningBanner}
      <TeacherDashboard
        key={session.uid}
        teacher={session.staff}
        students={scopedForTeacher}
        syncReady={staffSyncReady}
        syncError={staffSyncError}
        sessionReviewEvents={sessionReviewEvents}
        onReviewTask={handleStaffReviewTask}
        onLogout={handleLogout}
      />
    </>
  );
}
