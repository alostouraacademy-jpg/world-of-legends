import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  History,
  Loader2,
  Lock,
  MessageSquareText,
  Mic,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Trash2,
  Video,
  Volume2,
} from 'lucide-react';
import {
  formatArabicNoteDateTime,
  getStatusLabel,
  getTeacherNoteAuthorLabel,
  toArabicDigits,
} from '../data/academyData';
import {
  getSpellingCurriculumForClassroom,
  getSpellingDayLesson,
  getSpellingDayPlan,
  type SpellingDayLesson,
} from '../data/spellingCurriculum';
import {
  apiClient,
  type ManualTaskSubmitResponse,
  type RecordingUploadResponse,
} from '../services/apiClient';
import { audioService } from '../services/audioService';
import {
  CLIENT_MAX_RECORDING_DURATION_SECONDS,
  type CloudPlaybackState,
  formatRecordingDuration,
  formatRecordingSizeMb,
  type PendingLocalRecording,
  pickSupportedRecordingMimeType,
  recordingService,
  type RecordingSubjectId,
  validateLocalRecordingBeforeUpload,
} from '../services/recordingService';
import {
  DEFAULT_ACADEMY_ACCESS_SETTINGS,
  isAcademyDayOpen,
  type AcademyAccessSettings,
} from '../services/academySettingsService';
import { markSpellingReviewSeen } from '../services/studentFirestoreService';
import type {
  ClassroomId,
  SpellingAccessSettings,
  SpellingEvaluation,
  StudentRecord,
  TaskProgress,
} from '../types/academy';
import {
  AcademyDayGateNotice,
  getAcademyDayAccessMode,
} from './AcademyDayGate';
import { SlideLessonContainer } from './SlideLessonContainer';

export interface SpellingClassroomTheme {
  classroomId: ClassroomId;
  paletteLabel: string;
  primaryColor: string;
  accentColor: string;
  nameAr: string;
  cardBorderClass: string;
  cardSurfaceClass: string;
  badgeClass: string;
  buttonBgColor: string;
}

const SPELLING_THEMES: Record<ClassroomId, SpellingClassroomTheme> = {
  honey: {
    classroomId: 'honey',
    paletteLabel: 'بني وذهبي',
    primaryColor: '#78350F',
    accentColor: '#D97706',
    nameAr: 'فصل العسل (KG1)',
    cardBorderClass: 'border-amber-300',
    cardSurfaceClass: 'bg-amber-50/60',
    badgeClass: 'bg-amber-100 text-amber-900',
    buttonBgColor: '#78350F',
  },
  ocean: {
    classroomId: 'ocean',
    paletteLabel: 'أزرق وتركواز',
    primaryColor: '#0284C7',
    accentColor: '#0D9488',
    nameAr: 'فصل المحيط (KG2)',
    cardBorderClass: 'border-cyan-300',
    cardSurfaceClass: 'bg-cyan-50/60',
    badgeClass: 'bg-teal-100 text-teal-900',
    buttonBgColor: '#0284C7',
  },
  fun: {
    classroomId: 'fun',
    paletteLabel: 'وردي وأزرق',
    primaryColor: '#DB2777',
    accentColor: '#2563EB',
    nameAr: 'فصل مملكة المرح (KG3)',
    cardBorderClass: 'border-pink-300',
    cardSurfaceClass: 'bg-pink-50/50',
    badgeClass: 'bg-pink-100 text-pink-900',
    buttonBgColor: '#DB2777',
  },
  train: {
    classroomId: 'train',
    paletteLabel: 'أزرق وأبيض',
    primaryColor: '#1E3A8A',
    accentColor: '#2563EB',
    nameAr: 'فصل القطار (KG3)',
    cardBorderClass: 'border-blue-300',
    cardSurfaceClass: 'bg-white',
    badgeClass: 'bg-blue-100 text-blue-900',
    buttonBgColor: '#1E3A8A',
  },
};

export function getSpellingClassroomTheme(
  classroomId: ClassroomId
): SpellingClassroomTheme {
  return SPELLING_THEMES[classroomId] ?? SPELLING_THEMES.honey;
}

export function resolveGoogleDriveVideoUrls(rawUrl: string): {
  previewUrl: string;
  externalUrl: string;
} {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    return { previewUrl: '', externalUrl: '' };
  }

  const matchFileId = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (matchFileId?.[1]) {
    const id = matchFileId[1];
    return {
      previewUrl: `https://drive.google.com/file/d/${id}/preview`,
      externalUrl: trimmed.includes('/preview')
        ? `https://drive.google.com/file/d/${id}/view`
        : trimmed,
    };
  }

  const matchIdParam = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (matchIdParam?.[1]) {
    const id = matchIdParam[1];
    return {
      previewUrl: `https://drive.google.com/file/d/${id}/preview`,
      externalUrl: trimmed,
    };
  }

  return {
    previewUrl: trimmed,
    externalUrl: trimmed,
  };
}

/**
 * Authoritative Spelling day unlock check:
 * Depends strictly on the central Supervisor setting (academySettings/academy.openedDays)
 * or explicit unlockedDays list — NEVER on student.currentDay or legacy spellingSettings.maxOpenDay.
 */
export function isSpellingDayUnlocked(params: {
  day: number;
  academySettings?: AcademyAccessSettings;
  academySettingsLoaded?: boolean;
  academySettingsError?: string | null;
  /** @deprecated Legacy prop ignored operationally; kept only for type compatibility during transition. */
  spellingSettings?: SpellingAccessSettings;
  unlockedDays?: readonly number[];
}): boolean {
  const {
    day,
    academySettings,
    academySettingsLoaded,
    academySettingsError,
    unlockedDays,
  } = params;
  if (!Number.isInteger(day) || day < 1 || day > 10) return false;
  if (academySettingsError || academySettingsLoaded === false) return false;
  if (Array.isArray(unlockedDays)) {
    return unlockedDays.includes(day);
  }
  return isAcademyDayOpen(day, academySettings ?? DEFAULT_ACADEMY_ACCESS_SETTINGS);
}

export function getSpellingEvaluationLabel(evalType?: SpellingEvaluation): string {
  switch (evalType) {
    case 'mastered':
      return 'متقن';
    case 'needs_practice':
      return 'يحتاج تدريبًا';
    case 're_record':
      return 'إعادة التسجيل';
    default:
      return '';
  }
}

function formatArabicDateTime(iso?: string): string {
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

export interface SpellingLessonViewProps {
  student: StudentRecord;
  initialDay?: number;
  academySettings?: AcademyAccessSettings;
  academySettingsLoaded?: boolean;
  academySettingsError?: string | null;
  onRetryAcademySettings?: () => void;
  /** @deprecated Legacy prop ignored operationally. Use academySettings instead. */
  spellingSettings?: SpellingAccessSettings;
  /** @deprecated Legacy prop. Use academySettingsError instead. */
  spellingSettingsError?: string | null;
  /** @deprecated Legacy prop. Use onRetryAcademySettings instead. */
  onRetrySpellingSettings?: () => void;
  unlockedDays?: readonly number[];
  isSupervisorPreview?: boolean;
  lessonOverrides?: Partial<Record<number, Partial<SpellingDayLesson>>>;
  onSelectDay?: (day: number) => void | Promise<void>;
  onUploadRecording?: (
    subjectId: RecordingSubjectId,
    pending: PendingLocalRecording
  ) => Promise<RecordingUploadResponse>;
  onSubmitManualTask?: (
    subjectId: 'noor' | 'quran' | 'spelling',
    submission: { confirmedComplete: true; mode?: 'watch_only' },
    dayOverride?: number
  ) => Promise<ManualTaskSubmitResponse>;
  onMarkNotificationSeen?: (day: number, reviewedAt: string) => void;
  apiClientService?: typeof apiClient;
  onClose: () => void;
}

export const SpellingLessonView: React.FC<SpellingLessonViewProps> = ({
  student,
  initialDay,
  academySettings = DEFAULT_ACADEMY_ACCESS_SETTINGS,
  academySettingsLoaded,
  academySettingsError = null,
  onRetryAcademySettings,
  spellingSettingsError = null,
  onRetrySpellingSettings,
  unlockedDays,
  isSupervisorPreview,
  lessonOverrides,
  onUploadRecording,
  onSubmitManualTask,
  onMarkNotificationSeen,
  apiClientService = apiClient,
  onClose,
}) => {
  // Strictly bound to the authenticated student's classroomId — no switching allowed
  const classroomId = student.classroomId;
  const theme = getSpellingClassroomTheme(classroomId);
  const curriculum = useMemo(
    () => getSpellingCurriculumForClassroom(classroomId),
    [classroomId]
  );

  const effectiveSettingsError = academySettingsError ?? spellingSettingsError;
  const effectiveRetry = onRetryAcademySettings ?? onRetrySpellingSettings;
  const gateMode = getAcademyDayAccessMode({
    academySettings,
    academySettingsLoaded,
    academySettingsError: effectiveSettingsError,
    isSupervisorPreview,
  });
  const hasSettingsSyncError = gateMode === 'error';
  const isSettingsLoading = gateMode === 'loading';

  const openDays = useMemo(
    () =>
      isSupervisorPreview
        ? Array.from({ length: 10 }, (_, i) => i + 1)
        : hasSettingsSyncError || isSettingsLoading
        ? []
        : curriculum.days
            .filter((d) =>
              isSpellingDayUnlocked({
                day: d.day,
                academySettings,
                academySettingsLoaded,
                academySettingsError: effectiveSettingsError,
                unlockedDays,
              })
            )
            .map((d) => d.day),
    [
      curriculum.days,
      academySettings,
      academySettingsLoaded,
      effectiveSettingsError,
      unlockedDays,
      isSupervisorPreview,
      hasSettingsSyncError,
      isSettingsLoading,
    ]
  );

  const hasAnyOpenDay = openDays.length > 0;

  const [selectedDay, setSelectedDay] = useState<number>(() => {
    if (
      typeof initialDay === 'number' &&
      Number.isInteger(initialDay) &&
      openDays.includes(initialDay)
    ) {
      return initialDay;
    }
    const preferred = Math.max(1, Math.min(10, Math.round(student.currentDay || 1)));
    if (openDays.includes(preferred)) {
      return preferred;
    }
    return openDays[openDays.length - 1] ?? 1;
  });

  // Always clamp effective displayed day to a centrally opened day when at least 1 day is open
  const activeDay = useMemo(() => {
    if (!hasAnyOpenDay) return null;
    if (openDays.includes(selectedDay)) return selectedDay;
    return openDays[openDays.length - 1];
  }, [hasAnyOpenDay, openDays, selectedDay]);

  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(() => {
    if (
      typeof initialDay === 'number' &&
      openDays.includes(initialDay) &&
      student.days[initialDay]?.spelling?.spellingEvaluation
    ) {
      return 1;
    }
    return 0;
  });

  const currentDayLesson = useMemo<SpellingDayLesson | null>(() => {
    if (activeDay === null) return null;
    const base =
      getSpellingDayLesson(classroomId, activeDay) || curriculum.days[0];
    const override = lessonOverrides?.[activeDay];
    if (!override) return base;
    return {
      ...base,
      ...override,
      day: base.day,
      classroomId: base.classroomId,
    };
  }, [classroomId, activeDay, curriculum.days, lessonOverrides]);

  const activeTask: TaskProgress = useMemo(() => {
    if (activeDay === null) return { status: 'not_started' };
    return student.days[activeDay]?.spelling ?? { status: 'not_started' };
  }, [student.days, activeDay]);

  const activeDayPlan = useMemo(
    () => (activeDay !== null ? getSpellingDayPlan(activeDay) : null),
    [activeDay]
  );
  const requiresVideo = Boolean(activeDayPlan?.requiresVideo);
  const requiresRecording = Boolean(activeDayPlan?.requiresRecording);
  const isWatchOnlyDay = activeDayPlan?.mode === 'watch_only';
  const isWatchCompleted =
    activeTask.status === 'auto_approved' ||
    activeTask.status === 'teacher_approved';

  const isTaskLocked = Boolean(
    activeTask.spellingLocked ||
      activeTask.status === 'pending_review' ||
      activeTask.status === 'teacher_approved' ||
      activeTask.status === 'needs_practice'
  );

  const canRecordOrSubmit = activeDay !== null && requiresRecording && !isTaskLocked;

  const latestAttempt = useMemo(() => {
    if (!Array.isArray(activeTask.attempts) || activeTask.attempts.length === 0) {
      return undefined;
    }
    return activeTask.attempts[activeTask.attempts.length - 1];
  }, [activeTask.attempts]);

  const hasUnsubmittedUploadedAttempt = Boolean(
    canRecordOrSubmit &&
      activeTask.recording?.hasRecording &&
      (activeTask.status === 'not_started' ||
        (activeTask.status === 're_record_requested' &&
          latestAttempt &&
          !latestAttempt.evaluation))
  );

  // Audio recording state (in-memory ONLY prior to submit)
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recorderError, setRecorderError] = useState('');
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitSuccessMsg, setSubmitSuccessMsg] = useState('');
  const [watchCompleteBusy, setWatchCompleteBusy] = useState(false);
  const [watchCompleteError, setWatchCompleteError] = useState('');
  const [watchCompleteSuccess, setWatchCompleteSuccess] = useState('');
  const [confirmedDay5Video, setConfirmedDay5Video] = useState(false);
  const [pendingRecording, setPendingRecording] =
    useState<PendingLocalRecording | null>(() =>
      activeDay !== null
        ? recordingService.getPendingRecording(student.id, activeDay, 'spelling')
        : null
    );
  const [playbackState, setPlaybackState] = useState<CloudPlaybackState>(() =>
    recordingService.getPlaybackState()
  );
  const [isLocalPreviewPlaying, setIsLocalPreviewPlaying] = useState(false);

  const isAnyCloudSelfPlayingOrLoading =
    playbackState.status === 'playing' || playbackState.status === 'loading';

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const isMountedRef = useRef(true);
  const recordingSessionTokenRef = useRef(0);
  const recorderAbortedRef = useRef(false);
  const recordingStartedAtRef = useRef(0);
  const timerIntervalRef = useRef<number | null>(null);
  const announcedSpellingEvalRef = useRef<string | null>(null);

  const clearRecordingTimer = () => {
    if (timerIntervalRef.current !== null) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  const stopAndReleaseStream = (targetStream?: MediaStream | null) => {
    const streamToStop = targetStream ?? mediaStreamRef.current;
    if (streamToStop) {
      streamToStop.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors cleanly
        }
      });
    }
    if (!targetStream || targetStream === mediaStreamRef.current) {
      mediaStreamRef.current = null;
    }
  };

  const cleanupRecorderResources = (discardRecording: boolean) => {
    recordingSessionTokenRef.current++;
    recorderAbortedRef.current = discardRecording;
    clearRecordingTimer();

    const mr = mediaRecorderRef.current;
    if (mr) {
      if (discardRecording) {
        mr.ondataavailable = null;
        mr.onerror = null;
        mr.onstop = null;
      }
      if (mr.state === 'recording' || mr.state === 'paused') {
        try {
          mr.stop();
        } catch {
          // Ignore stop errors during teardown
        }
      }
      if (discardRecording) {
        mediaRecorderRef.current = null;
      }
    }
    if (discardRecording) {
      chunksRef.current = [];
    }
    stopAndReleaseStream();
  };

  useEffect(() => {
    isMountedRef.current = true;
    const unsubscribe = recordingService.subscribePlaybackState((next) => {
      if (isMountedRef.current) {
        setPlaybackState(next);
      }
    });
    return () => {
      isMountedRef.current = false;
      unsubscribe();
      cleanupRecorderResources(true);
      recordingService.stopPlayback();
      audioService.setChildRecordingActive(false);
      audioService.setChildSelfPlaybackActive(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    audioService.setChildRecordingActive(isRecording);
  }, [isRecording]);

  useEffect(() => {
    audioService.setChildSelfPlaybackActive(
      isAnyCloudSelfPlayingOrLoading || isLocalPreviewPlaying
    );
  }, [isAnyCloudSelfPlayingOrLoading, isLocalPreviewPlaying]);

  useEffect(() => {
    cleanupRecorderResources(true);
    recordingService.stopPlayback();
    setIsRecording(false);
    setIsLocalPreviewPlaying(false);
    setElapsedSec(0);
    setRecorderError('');
    setSubmitSuccessMsg('');
    setWatchCompleteBusy(false);
    setWatchCompleteError('');
    setWatchCompleteSuccess('');
    setConfirmedDay5Video(false);
    if (activeDay !== null) {
      setPendingRecording(
        recordingService.getPendingRecording(student.id, activeDay, 'spelling')
      );
    } else {
      setPendingRecording(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id, activeDay]);

  // Mark seen whenever student opens an evaluated Spelling day
  useEffect(() => {
    if (activeDay === null) return;
    const evalStamp =
      activeTask.reviewedAt ||
      activeTask.updatedAt ||
      (activeTask.reviewHistory && activeTask.reviewHistory.length > 0
        ? activeTask.reviewHistory[activeTask.reviewHistory.length - 1]?.reviewedAt
        : undefined);
    if (activeTask.spellingEvaluation && evalStamp) {
      markSpellingReviewSeen(student.id, activeDay, evalStamp);
      onMarkNotificationSeen?.(activeDay, evalStamp);
    }
  }, [
    student.id,
    activeDay,
    activeTask.spellingEvaluation,
    activeTask.reviewedAt,
    activeTask.updatedAt,
    activeTask.reviewHistory,
    onMarkNotificationSeen,
  ]);

  const handleStopRecording = () => {
    recordingSessionTokenRef.current++;
    recorderAbortedRef.current = false;
    clearRecordingTimer();

    const mr = mediaRecorderRef.current;
    if (mr && (mr.state === 'recording' || mr.state === 'paused')) {
      try {
        mr.stop();
      } catch {
        stopAndReleaseStream();
        mediaRecorderRef.current = null;
        chunksRef.current = [];
      }
    } else {
      stopAndReleaseStream();
    }
    if (isMountedRef.current) {
      setIsRecording(false);
    }
  };

  const handleStartRecording = async () => {
    if (!isMountedRef.current || !canRecordOrSubmit || activeDay === null || submitBusy) {
      return;
    }

    recordingService.stopPlayback();
    setIsLocalPreviewPlaying(false);
    audioService.stopAll();
    setRecorderError('');
    setSubmitSuccessMsg('');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setRecorderError(
        'المتصفح الحالي لا يدعم التسجيل الصوتي بالميكروفون. يرجى استخدام متصفح حديث على الآيفون أو الآيباد أو الكمبيوتر.'
      );
      return;
    }

    cleanupRecorderResources(true);
    const sessionToken = ++recordingSessionTokenRef.current;
    const recordingDay = activeDay;

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      if (
        !isMountedRef.current ||
        recordingSessionTokenRef.current !== sessionToken
      ) {
        stopAndReleaseStream(stream);
        return;
      }

      mediaStreamRef.current = stream;
      recorderAbortedRef.current = false;
      chunksRef.current = [];

      const preferredMimeType = pickSupportedRecordingMimeType();
      const mr = preferredMimeType
        ? new MediaRecorder(stream, { mimeType: preferredMimeType })
        : new MediaRecorder(stream);

      mr.ondataavailable = (e) => {
        if (!isMountedRef.current || recorderAbortedRef.current) return;
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      mr.onerror = () => {
        clearRecordingTimer();
        stopAndReleaseStream(stream);
        mediaRecorderRef.current = null;
        chunksRef.current = [];
        if (isMountedRef.current) {
          setIsRecording(false);
          setRecorderError('حدث خطأ أثناء التسجيل الصوتي. يمكنك المحاولة مجددًا.');
        }
      };

      mr.onstop = () => {
        clearRecordingTimer();
        stopAndReleaseStream(stream);
        if (mediaRecorderRef.current === mr) {
          mediaRecorderRef.current = null;
        }
        const recordedChunks = chunksRef.current;
        chunksRef.current = [];

        if (!isMountedRef.current || recorderAbortedRef.current) {
          return;
        }

        const durationSec = Math.max(
          0,
          (Date.now() - recordingStartedAtRef.current) / 1000
        );
        const realMimeType = (
          mr.mimeType ||
          preferredMimeType ||
          recordedChunks[0]?.type ||
          ''
        ).trim();
        const blob =
          recordedChunks.length > 0
            ? new Blob(recordedChunks, {
                type: realMimeType || 'audio/mp4',
              })
            : new Blob([], { type: realMimeType || 'audio/mp4' });

        const validation = validateLocalRecordingBeforeUpload({
          blob,
          durationSec,
          mimeType: realMimeType,
        });

        if (!validation.valid) {
          setRecorderError(validation.message);
          return;
        }

        // Save strictly in memory so child can listen, delete, or re-record BEFORE submitting
        const savedPending = recordingService.savePendingRecording({
          studentId: student.id,
          day: recordingDay,
          subjectId: 'spelling',
          blob,
          durationSec: validation.durationSec,
          mimeType: validation.normalizedMime,
          uploadStatus: 'ready',
        });

        setPendingRecording(savedPending);
      };

      mediaRecorderRef.current = mr;
      recordingStartedAtRef.current = Date.now();
      setElapsedSec(0);
      mr.start();

      timerIntervalRef.current = setInterval(() => {
        if (!isMountedRef.current) return;
        const sec = Math.floor(
          (Date.now() - recordingStartedAtRef.current) / 1000
        );
        setElapsedSec(sec);
        if (sec >= CLIENT_MAX_RECORDING_DURATION_SECONDS) {
          setRecorderError(
            'تم إيقاف التسجيل تلقائيًا عند الوصول إلى الحد الأقصى (٣ دقائق).'
          );
          handleStopRecording();
        }
      }, 250) as unknown as number;

      if (isMountedRef.current) {
        setIsRecording(true);
      }
    } catch {
      clearRecordingTimer();
      stopAndReleaseStream(stream);
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      if (isMountedRef.current) {
        setIsRecording(false);
        setRecorderError(
          'تعذّر الوصول للميكروفون. تأكد من السماح للمتصفح باستخدام الميكروفون ثم أعد المحاولة.'
        );
      }
    }
  };

  const handleDeletePendingRecording = () => {
    if (activeDay === null || submitBusy) return;
    setIsLocalPreviewPlaying(false);
    recordingService.clearPendingRecording(student.id, activeDay, 'spelling');
    setPendingRecording(null);
    setRecorderError('');
    setSubmitSuccessMsg('');
  };

  const handleSubmitRecordingToTeacher = async () => {
    if (activeDay === null || !canRecordOrSubmit || submitBusy) return;
    if (!onSubmitManualTask) return;

    setIsLocalPreviewPlaying(false);
    setRecorderError('');
    setSubmitSuccessMsg('');
    setSubmitBusy(true);

    try {
      if (pendingRecording) {
        if (!onUploadRecording) {
          throw new Error('خدمة رفع التسجيل غير متاحة حاليًا.');
        }
        const uploadingState: PendingLocalRecording = {
          ...pendingRecording,
          uploadStatus: 'uploading',
          errorMessage: undefined,
        };
        setPendingRecording(uploadingState);
        await onUploadRecording('spelling', uploadingState);
        if (!isMountedRef.current) return;
        setPendingRecording(null);
      } else if (!hasUnsubmittedUploadedAttempt) {
        throw new Error('يرجى تسجيل قراءة الدرس أولًا قبل الإرسال للمعلمة.');
      }

      const submitRes = await onSubmitManualTask(
        'spelling',
        { confirmedComplete: true },
        activeDay
      );
      if (!isMountedRef.current) return;

      audioService.playSuccess();
      audioService.playCatalogClip('submit_homework');
      setSubmitSuccessMsg(
        submitRes.feedback ||
          'تم إرسال تسجيل التهجي للمعلمة بنجاح، وتم قفل التسجيل بانتظار المراجعة.'
      );
    } catch (err) {
      if (!isMountedRef.current) return;
      if (pendingRecording) {
        const latestPending = recordingService.getPendingRecording(
          student.id,
          activeDay,
          'spelling'
        );
        setPendingRecording(latestPending);
      }
      setRecorderError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر إرسال التسجيل للمعلمة، يمكنك المحاولة مجددًا.'
      );
    } finally {
      if (isMountedRef.current) {
        setSubmitBusy(false);
      }
    }
  };

  const handleToggleCloudPlayback = async (attemptNumber?: number) => {
    if (activeDay === null) return;
    const suffix =
      typeof attemptNumber === 'number' ? `_att${attemptNumber}` : '';
    const key = `self_${activeDay}_spelling${suffix}`;
    if (playbackState.status === 'playing' && playbackState.key === key) {
      recordingService.stopPlayback();
      return;
    }
    audioService.stopAll();
    try {
      await recordingService.playCloudRecording({
        day: activeDay,
        subjectId: 'spelling',
        attemptNumber,
      });
    } catch {
      // Handled via playbackState listener
    }
  };

  const handleConfirmWatchComplete = async () => {
    if (activeDay === null || !activeDayPlan) return;
    if (activeDayPlan.mode === 'video_and_record') {
      audioService.playClick();
      setConfirmedDay5Video(true);
      setCurrentSlideIndex(1);
      return;
    }
    if (!isWatchOnlyDay || watchCompleteBusy) return;
    setWatchCompleteError('');
    setWatchCompleteSuccess('');
    if (!onSubmitManualTask) {
      setWatchCompleteError('خدمة حفظ الإكمال غير متاحة حاليًا.');
      return;
    }
    setWatchCompleteBusy(true);
    try {
      const res = await onSubmitManualTask(
        'spelling',
        { confirmedComplete: true, mode: 'watch_only' },
        activeDay
      );
      if (!isMountedRef.current) return;
      if (res.submitted) {
        audioService.playSuccess();
        setWatchCompleteSuccess(
          res.feedback || 'أحسنت! تم حفظ إكمال مشاهدة درس التهجي بنجاح.'
        );
      } else {
        setWatchCompleteError('تعذر حفظ إكمال المشاهدة حاليًا، يرجى المحاولة مجددًا.');
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setWatchCompleteError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر حفظ إكمال المشاهدة حاليًا، يرجى المحاولة مجددًا.'
      );
    } finally {
      if (isMountedRef.current) {
        setWatchCompleteBusy(false);
      }
    }
  };

  const slides = useMemo(() => {
    if (!activeDayPlan) {
      return [
        {
          id: 'video' as const,
          title: 'فيديو درس التهجي',
          subtitle: 'شاهد فيديو الدرس ثم اضغط «تم إكمال المشاهدة»',
        },
      ];
    }
    if (activeDayPlan.mode === 'watch_only') {
      return [
        {
          id: 'video' as const,
          title: 'فيديو درس التهجي',
          subtitle: 'شاهد فيديو الدرس كاملًا ثم اضغط «تم إكمال المشاهدة»',
        },
        {
          id: 'completion' as const,
          title: 'ملخص يوم التهجي',
          subtitle: 'متابعة حالة إكمال المشاهدة لهذا اليوم',
        },
      ];
    }
    if (activeDayPlan.mode === 'phrase_and_record') {
      return [
        {
          id: 'content' as const,
          title: 'القراءة والتسجيل الصوتي',
          subtitle: 'اقرأ العبارة بالرسم العثماني وسجّل صوتك حتى ٣ دقائق ثم أرسله للمعلمة',
        },
        {
          id: 'completion' as const,
          title: 'ملخص يوم التهجي',
          subtitle: 'متابعة حالة الإرسال وتقييم المعلمة لليوم العاشر',
        },
      ];
    }
    return [
      {
        id: 'video' as const,
        title: 'فيديو درس التهجي',
        subtitle: 'شاهد فيديو الدرس أولًا ثم انتقل إلى عبارة البسملة والتسجيل الصوتي',
      },
      {
        id: 'content' as const,
        title: 'عبارة البسملة والتسجيل الصوتي',
        subtitle: 'اقرأ البسملة بالرسم العثماني وسجّل صوتك حتى ٣ دقائق ثم أرسله للمعلمة',
      },
      {
        id: 'completion' as const,
        title: 'ملخص يوم التهجي',
        subtitle: 'متابعة حالة الإرسال وتقييم المعلمة لليوم الخامس',
      },
    ];
  }, [activeDayPlan]);

  const totalSlides = hasAnyOpenDay ? slides.length : 1;
  const safeSlideIndex = hasAnyOpenDay
    ? Math.max(0, Math.min(totalSlides - 1, currentSlideIndex))
    : 0;
  const currentSlide = slides[safeSlideIndex] || slides[0];

  // Announce evaluation once when child views an evaluated spelling content slide
  useEffect(() => {
    if (!hasAnyOpenDay || !currentDayLesson || activeDay === null) return;
    if (currentSlide.id !== 'content') return;
    if (isRecording || isLocalPreviewPlaying || isAnyCloudSelfPlayingOrLoading) return;

    const evalStamp =
      activeTask.reviewedAt ||
      activeTask.updatedAt ||
      activeTask.status ||
      'eval';
    const isMastered =
      activeTask.spellingEvaluation === 'mastered' ||
      activeTask.status === 'teacher_approved';
    const isReRecord = activeTask.spellingEvaluation === 're_record';
    if (!isMastered && !isReRecord) return;

    const announceToken = `${student.id}:${activeDay}:${isMastered ? 'mastered' : 're_record'}:${evalStamp}`;
    if (announcedSpellingEvalRef.current === announceToken) return;
    announcedSpellingEvalRef.current = announceToken;

    if (isMastered) {
      audioService.playCatalogClip('teacher_approval', {
        dedupeWindowMs: 3000,
      });
    } else if (isReRecord) {
      audioService.playCatalogClip('try_again', {
        dedupeWindowMs: 3000,
      });
    }
  }, [
    hasAnyOpenDay,
    currentDayLesson,
    activeDay,
    currentSlide.id,
    isRecording,
    isLocalPreviewPlaying,
    isAnyCloudSelfPlayingOrLoading,
    student.id,
    activeTask.spellingEvaluation,
    activeTask.status,
    activeTask.reviewedAt,
    activeTask.updatedAt,
  ]);

  const handleDaySelect = (day: number) => {
    const allowed =
      Boolean(isSupervisorPreview) ||
      isSpellingDayUnlocked({
        day,
        academySettings,
        academySettingsLoaded,
        academySettingsError: effectiveSettingsError,
        unlockedDays,
      });
    if (!allowed) return;
    audioService.playClick();
    // Selecting an open Spelling day stays strictly local to this view.
    setSelectedDay(day);
    setCurrentSlideIndex(0);
  };

  const handlePrev = () => {
    if (!hasAnyOpenDay) return;
    if (safeSlideIndex > 0) {
      audioService.playClick();
      setCurrentSlideIndex((prev) => Math.max(0, prev - 1));
    }
  };

  const handleNext = () => {
    if (!hasAnyOpenDay) return;
    if (safeSlideIndex < totalSlides - 1) {
      audioService.playClick();
      setCurrentSlideIndex((prev) => Math.min(totalSlides - 1, prev + 1));
    } else {
      audioService.playSuccess();
      onClose();
    }
  };

  const [secureVideoUrl, setSecureVideoUrl] = useState<string>('');
  const [isVideoLoading, setIsVideoLoading] = useState<boolean>(false);
  const [videoLoadError, setVideoLoadError] = useState<string>('');

  useEffect(() => {
    if (activeDay === null || !requiresVideo) {
      setSecureVideoUrl('');
      setIsVideoLoading(false);
      setVideoLoadError('');
      return;
    }
    let isCancelled = false;
    setIsVideoLoading(true);
    setVideoLoadError('');
    apiClientService
      .getSpellingVideoUrl(activeDay)
      .then((res) => {
        if (!isCancelled) {
          setSecureVideoUrl(res.googleDriveVideoUrl ?? '');
          setIsVideoLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!isCancelled) {
          setIsVideoLoading(false);
          setVideoLoadError(
            err instanceof Error && err.message ? err.message : 'تعذر جلب فيديو الدرس بشكل آمن.'
          );
        }
      });
    return () => {
      isCancelled = true;
    };
  }, [activeDay, requiresVideo, apiClientService]);

  const { previewUrl, externalUrl } = useMemo(
    () => resolveGoogleDriveVideoUrls(secureVideoUrl),
    [secureVideoUrl]
  );

  const hasWrittenContent = Boolean(
    currentDayLesson &&
      (currentDayLesson.focusLetters.length > 0 ||
        currentDayLesson.sampleWords.length > 0)
  );

  const attemptsList = activeTask.attempts ?? [];
  const reviewHistoryList = activeTask.reviewHistory ?? [];

  const daySelectorStrip = (
    <div
      className="w-full flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
      aria-label="أيام منهج التهجي العشرة"
      data-testid="spelling-day-selector"
    >
      {curriculum.days.map((d) => {
        const isUnlocked =
          isSupervisorPreview ||
          (!hasSettingsSyncError &&
            !isSettingsLoading &&
            isSpellingDayUnlocked({
              day: d.day,
              academySettings,
              academySettingsLoaded,
              academySettingsError: effectiveSettingsError,
              unlockedDays,
            }));
        const isSelected = isUnlocked && activeDay === d.day;
        const dayTask = student.days[d.day]?.spelling;
        const dayStatus = dayTask?.status ?? 'not_started';

        return (
          <button
            key={d.day}
            type="button"
            data-spelling-day={d.day}
            data-day-locked={!isUnlocked ? 'true' : 'false'}
            onClick={() => handleDaySelect(d.day)}
            disabled={!isUnlocked}
            aria-disabled={!isUnlocked}
            className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all flex items-center gap-1.5 tabular-nums ${
              isSelected
                ? 'text-white shadow-md scale-105'
                : !isUnlocked
                ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-70'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 cursor-pointer'
            }`}
            style={
              isSelected
                ? {
                    background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.accentColor})`,
                  }
                : undefined
            }
          >
            {!isUnlocked ? (
              <Lock className="w-3.5 h-3.5 shrink-0" />
            ) : dayStatus === 'teacher_approved' || dayStatus === 'auto_approved' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
            ) : dayStatus === 're_record_requested' ? (
              <RefreshCw className="w-3.5 h-3.5 shrink-0 text-rose-500" />
            ) : dayStatus === 'pending_review' ? (
              <Clock className="w-3.5 h-3.5 shrink-0 text-amber-500" />
            ) : null}
            <span>اليوم {toArabicDigits(d.day)}</span>
          </button>
        );
      })}
    </div>
  );

  const remainingSec = Math.max(0, CLIENT_MAX_RECORDING_DURATION_SECONDS - elapsedSec);
  const recordingProgressPct = Math.min(
    100,
    Math.round((elapsedSec / CLIENT_MAX_RECORDING_DURATION_SECONDS) * 100)
  );

  return (
    <SlideLessonContainer
      titleAr={
        activeDay !== null
          ? `مادة التهجي — اليوم ${toArabicDigits(activeDay)}`
          : 'مادة التهجي — الأيام مغلقة حاليًا'
      }
      subtitleAr={
        currentDayLesson?.titleAr ??
        'تفتح المشرفة العامة أيام التهجي يدويًا واحدًا تلو الآخر'
      }
      currentSlideIndex={safeSlideIndex}
      totalSlides={totalSlides}
      onPrev={handlePrev}
      onNext={handleNext}
      canPrev={hasAnyOpenDay && safeSlideIndex > 0}
      canNext={hasAnyOpenDay}
      isLastSlide={hasAnyOpenDay && safeSlideIndex === totalSlides - 1}
      primaryColor={theme.primaryColor}
      accentColor={theme.accentColor}
      classroomNameAr={theme.nameAr}
      resetScrollKey={`${classroomId}_${activeDay ?? 'locked'}`}
      headerSlot={daySelectorStrip}
      onClose={onClose}
    >

      {/* Error, Loading, or Locked State: Never display days as open when Firestore settings are unconfirmed */}
      {(!hasAnyOpenDay || !currentDayLesson || activeDay === null) && (
        isSettingsLoading ? (
          <AcademyDayGateNotice
            mode="loading"
            subjectLabelAr="التهجي"
            onClose={onClose}
          />
        ) : hasSettingsSyncError ? (
          <div
            role="alert"
            data-spelling-settings-error="true"
            className="w-full max-w-xl mx-auto p-8 rounded-3xl border-2 border-rose-300 bg-rose-50 text-center space-y-4"
          >
            <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-md">
              <AlertCircle className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg sm:text-xl font-extrabold text-rose-950 font-display">
                تعذر تحميل حالة فتح أيام الأكاديمية
              </h3>
              <p className="text-xs sm:text-sm text-rose-800 font-semibold leading-relaxed max-w-md mx-auto">
                {effectiveSettingsError}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              {effectiveRetry && (
                <button
                  type="button"
                  data-spelling-settings-retry="true"
                  data-academy-settings-retry="true"
                  onClick={effectiveRetry}
                  className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>إعادة المحاولة</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="px-6 py-2.5 rounded-xl text-sm font-bold bg-white border border-rose-200 text-rose-900 shadow-sm cursor-pointer hover:bg-rose-100"
              >
                العودة إلى صفحة الفصل
              </button>
            </div>
          </div>
        ) : (
          <div
            data-spelling-locked-state="true"
            className={`w-full max-w-xl mx-auto p-8 rounded-3xl border-2 ${theme.cardBorderClass} ${theme.cardSurfaceClass} text-center space-y-4`}
          >
            <div
              className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-white shadow-md"
              style={{ backgroundColor: theme.buttonBgColor }}
            >
              <Lock className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display">
                أيام التهجي مغلقة حاليًا
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed max-w-md mx-auto">
                تبدأ جميع أيام الأكاديمية العشرة مغلقة. سيتم فتح الأيام يدويًا بواسطة المشرفة العامة لجميع المواد والفصول.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl text-sm font-bold text-white shadow-sm cursor-pointer hover:opacity-90"
              style={{ backgroundColor: theme.buttonBgColor }}
            >
              العودة إلى صفحة الفصل
            </button>
          </div>
        )
      )}

      {/* Slide 1: Video Slide (Only rendered when activeDay is centrally opened) */}
      {hasAnyOpenDay &&
        currentDayLesson &&
        activeDay !== null &&
        currentSlide.id === 'video' && (
          <div
            className="w-full max-w-2xl mx-auto space-y-5 flex flex-col items-center"
            data-spelling-slide="video"
          >
            <div className="flex items-center justify-between w-full gap-3">
              <div className="flex items-center gap-3">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0"
                  style={{ backgroundColor: theme.buttonBgColor }}
                >
                  <Video className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
                    {currentDayLesson.titleAr}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    {currentDayLesson.subtitleAr}
                  </p>
                </div>
              </div>
              <span
                className={`hidden sm:inline-flex px-3 py-1 rounded-full text-xs font-bold ${theme.badgeClass}`}
              >
                {theme.paletteLabel}
              </span>
            </div>

            {isVideoLoading ? (
              <div className="w-full aspect-video rounded-2xl bg-slate-900 flex flex-col items-center justify-center gap-3 text-white p-6 text-center shadow-lg">
                <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
                <p className="text-sm font-bold">جارٍ جلب فيديو الدرس بشكل آمن من الخادم...</p>
              </div>
            ) : videoLoadError ? (
              <div className="w-full p-6 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-center space-y-3 shadow-sm">
                <AlertCircle className="w-8 h-8 mx-auto text-rose-600" />
                <p className="text-sm font-bold">{videoLoadError}</p>
                <button
                  type="button"
                  onClick={() => {
                    if (activeDay !== null) {
                      setIsVideoLoading(true);
                      setVideoLoadError('');
                      apiClientService
                        .getSpellingVideoUrl(activeDay)
                        .then((res) => {
                          setSecureVideoUrl(res.googleDriveVideoUrl ?? '');
                          setIsVideoLoading(false);
                        })
                        .catch((err: unknown) => {
                          setIsVideoLoading(false);
                          setVideoLoadError(err instanceof Error ? err.message : 'تعذر الاتصال.');
                        });
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
                >
                  إعادة المحاولة
                </button>
              </div>
            ) : previewUrl ? (
              <div className="w-full space-y-4">
                <div
                  className={`relative w-full aspect-video rounded-2xl overflow-hidden shadow-lg border-2 ${theme.cardBorderClass} bg-slate-950`}
                >
                  <iframe
                    src={previewUrl}
                    title={currentDayLesson.titleAr}
                    className="w-full h-full border-0"
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                  />
                </div>

                <div
                  className={`p-4 rounded-2xl border ${theme.cardBorderClass} ${theme.cardSurfaceClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                >
                  <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed">
                    عند الحاجة يمكنك فتح الفيديو في نافذة مستقلة، وعند الانتهاء أغلق النافذة وعد إلى هذه الصفحة لإكمال الدرس وتسجيل قراءتك.
                  </p>
                  <a
                    href={externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-spelling-external-link="true"
                    className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white shadow-sm inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 shrink-0 cursor-pointer"
                    style={{ backgroundColor: theme.buttonBgColor }}
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>فتح الفيديو في نافذة مستقلة</span>
                  </a>
                </div>
              </div>
            ) : (
              <div
                data-spelling-empty-video="true"
                className={`w-full p-8 rounded-3xl border-2 border-dashed ${theme.cardBorderClass} ${theme.cardSurfaceClass} text-center space-y-4`}
              >
                <div
                  className="w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-white shadow-md"
                  style={{ backgroundColor: theme.buttonBgColor }}
                >
                  <Play className="w-8 h-8" />
                </div>
                <div className="space-y-2">
                  <h4 className="text-base sm:text-lg font-extrabold text-slate-900">
                    لم يُضف رابط فيديو الدرس بعد
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-700 max-w-md mx-auto leading-relaxed">
                    رابط فيديو Google Drive الخاص باليوم {toArabicDigits(activeDay)} غير مضاف حاليًا. سيتم تشغيله هنا فور إدخال الرابط المعتمد.
                  </p>
                </div>
              </div>
            )}

            {/* Watch Completion Action — NO recording on Days 1–4 & 6–9; Day 5 advances to Basmalah + Recording */}
            <div className="w-full p-4 sm:p-5 rounded-3xl bg-white border-2 border-emerald-200 shadow-sm space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                    {activeDayPlan?.mode === 'video_and_record'
                      ? 'بعد الانتهاء من مشاهدة الفيديو:'
                      : 'هل شاهدت الفيديو كاملًا؟'}
                  </h4>
                  <p className="text-xs text-slate-600">
                    {activeDayPlan?.mode === 'video_and_record'
                      ? 'اضغط لتأكيد المشاهدة والانتقال إلى عبارة البسملة وتسجيل صوتك (حتى ٣ دقائق).'
                      : 'اضغط على الزر لحفظ إكمال مشاهدة درس اليوم (لا يوجد تسجيل صوتي في هذا اليوم).'}
                  </p>
                </div>
                <button
                  type="button"
                  data-spelling-watch-complete="true"
                  disabled={watchCompleteBusy || (isWatchOnlyDay && isWatchCompleted)}
                  onClick={() => void handleConfirmWatchComplete()}
                  className={`min-h-[52px] px-6 py-3 rounded-2xl text-white text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-md shrink-0 active:scale-[0.98] transition-colors ${
                    isWatchOnlyDay && isWatchCompleted
                      ? 'bg-emerald-700 opacity-90 cursor-default'
                      : 'bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 cursor-pointer'
                  }`}
                >
                  {watchCompleteBusy ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                      <span>جارٍ الحفظ...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5 shrink-0" />
                      <span>
                        {isWatchOnlyDay && isWatchCompleted
                          ? 'تم إكمال المشاهدة ✓'
                          : activeDayPlan?.mode === 'video_and_record'
                          ? 'تم إكمال المشاهدة — الانتقال للتسجيل'
                          : 'تم إكمال المشاهدة'}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {activeDayPlan?.mode === 'video_and_record' && confirmedDay5Video && (
                <p className="text-xs font-bold text-emerald-700">
                  تم تأكيد مشاهدة فيديو اليوم الخامس — يمكنك التسجيل في الشريحة التالية.
                </p>
              )}

              {watchCompleteSuccess && (
                <div
                  role="status"
                  data-spelling-watch-success="true"
                  className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-bold flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{watchCompleteSuccess}</span>
                </div>
              )}

              {watchCompleteError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{watchCompleteError}</span>
                </div>
              )}
            </div>
          </div>
        )}

      {/* Slide 2: Uthmanic Phrase + Spacious 180s Voice Recorder (ONLY Days 5 & 10) */}
      {hasAnyOpenDay &&
        currentDayLesson &&
        activeDay !== null &&
        requiresRecording &&
        currentSlide.id === 'content' && (
          <div
            className="w-full max-w-3xl mx-auto space-y-6"
            data-spelling-slide="content"
          >
            {/* Teacher Evaluation & Note Banner when reviewed */}
            {(activeTask.spellingEvaluation || activeTask.teacherNote) && (
              <div
                data-spelling-evaluation-banner={activeTask.spellingEvaluation ?? 'note'}
                className={`p-4 sm:p-5 rounded-3xl border-2 space-y-2 ${
                  activeTask.spellingEvaluation === 'mastered'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : activeTask.spellingEvaluation === 're_record'
                    ? 'bg-rose-50 border-rose-300 text-rose-950'
                    : 'bg-sky-50 border-sky-300 text-sky-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-extrabold text-sm sm:text-base">
                    {activeTask.spellingEvaluation === 'mastered' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    ) : activeTask.spellingEvaluation === 're_record' ? (
                      <RefreshCw className="w-5 h-5 text-rose-600 shrink-0" />
                    ) : (
                      <MessageSquareText className="w-5 h-5 text-sky-700 shrink-0" />
                    )}
                    <span>
                      تقييم المعلمة:{' '}
                      {activeTask.spellingEvaluation
                        ? getSpellingEvaluationLabel(activeTask.spellingEvaluation)
                        : getStatusLabel(activeTask.status)}
                    </span>
                  </div>
                  {(activeTask.noteUpdatedBy || activeTask.reviewedBy || activeTask.teacherNote) && (
                    <span className="text-xs font-bold opacity-80">
                      بواسطة {getTeacherNoteAuthorLabel(activeTask, student.classroomId, 'spelling')}
                      {(activeTask.noteUpdatedAt ||
                        activeTask.reviewedAt ||
                        activeTask.updatedAt) &&
                        ` · ${formatArabicNoteDateTime(
                          activeTask.noteUpdatedAt ||
                            activeTask.reviewedAt ||
                            activeTask.updatedAt
                        )}`}
                    </span>
                  )}
                </div>
                {activeTask.teacherNote && (
                  <p className="text-xs sm:text-sm font-semibold leading-relaxed">
                    ملاحظة المعلمة: {activeTask.teacherNote}
                  </p>
                )}
              </div>
            )}

            {/* Lesson Written Content Card */}
            <div className="flex items-center gap-3">
              <div
                className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0"
                style={{ backgroundColor: theme.buttonBgColor }}
              >
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-slate-900 font-display">
                  محتوى الدرس المكتوب — اليوم {toArabicDigits(activeDay)}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600">
                  اقرأ المحتوى كاملًا في تسجيل صوتي واحد ثم استمع له وأرسله للمعلمة
                </p>
              </div>
            </div>

            <div
              className={`p-6 rounded-3xl border-2 ${theme.cardBorderClass} bg-white shadow-sm space-y-5`}
            >
              {hasWrittenContent ? (
                <>
                  {currentDayLesson.focusLetters.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                        حروف ومقاطع الدرس
                      </span>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {currentDayLesson.focusLetters.map((letter, idx) => (
                          <span
                            key={idx}
                            className="px-4 py-2 rounded-2xl text-base font-black text-white shadow-sm"
                            style={{ backgroundColor: theme.buttonBgColor }}
                          >
                            {letter}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {currentDayLesson.sampleWords.length > 0 && (
                    <div className="space-y-2 pt-3 border-t border-slate-100">
                      <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                        الكلمات المعتمدة
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        {currentDayLesson.sampleWords.map((word, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 flex items-center justify-between text-sm font-bold text-slate-800"
                          >
                            <span>{word}</span>
                            <Sparkles className="w-4 h-4 text-amber-500" />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div
                  data-spelling-written-placeholder="true"
                  className={`p-6 rounded-2xl ${theme.cardSurfaceClass} border ${theme.cardBorderClass} text-center space-y-2`}
                >
                  <h4 className="text-base font-extrabold text-slate-900">
                    مساحة محتوى الدرس المكتوب جاهزة لليوم {toArabicDigits(activeDay)}
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed max-w-md mx-auto">
                    سيظهر هنا المحتوى المكتوب المعتمد لهذا اليوم فور إضافته في ملف المنهج الموحد دون أي نصوص مضافة خارج المنهج.
                  </p>
                </div>
              )}
            </div>

            {/* Voice Recording Panel for Child's Reading (Days 5 & 10 — Max 180s / 3 min) */}
            <div
              data-spelling-recorder="true"
              data-spelling-recording-locked={isTaskLocked ? 'true' : 'false'}
              data-spelling-max-duration={CLIENT_MAX_RECORDING_DURATION_SECONDS}
              className={`p-5 sm:p-8 rounded-3xl border-2 ${theme.cardBorderClass} ${theme.cardSurfaceClass} space-y-6 shadow-sm`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base sm:text-xl font-extrabold text-slate-900 font-display flex items-center gap-2">
                    <Mic className="w-5 h-5 sm:w-6 sm:h-6 text-rose-600 shrink-0" />
                    <span>تسجيل قراءة درس اليوم {toArabicDigits(activeDay)}</span>
                  </h4>
                  <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                    الحد الأقصى للتسجيل: ٣ دقائق (١٨٠ ثانية) — تبقى العبارة ظاهرة أمامك طوال التسجيل
                  </p>
                </div>
                <span
                  className={`px-3 py-1 rounded-xl text-xs font-extrabold ${
                    activeTask.status === 'teacher_approved'
                      ? 'bg-emerald-100 text-emerald-900'
                      : activeTask.status === 'needs_practice'
                      ? 'bg-sky-100 text-sky-900'
                      : activeTask.status === 're_record_requested'
                      ? 'bg-rose-100 text-rose-900'
                      : activeTask.status === 'pending_review'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-white border border-slate-200 text-slate-700'
                  }`}
                >
                  {getStatusLabel(activeTask.status)}
                </span>
              </div>

              {/* Large Uthmanic Phrase Card kept visible throughout recording */}
              <div
                data-spelling-recording-card="true"
                data-spelling-phrase-day={activeDay}
                className="w-full p-6 sm:p-8 rounded-3xl bg-gradient-to-br from-amber-50/90 via-white to-emerald-50/60 border-2 border-amber-300 shadow-sm text-center space-y-3"
              >
                <div className="text-xs sm:text-sm font-extrabold text-amber-800">
                  {activeDayPlan?.phraseLabelAr || 'اقرأ العبارة بالرسم العثماني'}
                </div>
                <div
                  className="text-3xl sm:text-4xl md:text-[2.6rem] font-black text-slate-900 py-5 px-4 sm:px-6 rounded-2xl bg-white/95 border border-amber-200/80 shadow-2xs leading-[2]"
                  style={{ fontFamily: "'Amiri', 'Traditional Arabic', 'Scheherazade New', serif" }}
                  dir="rtl"
                >
                  {activeDayPlan?.phraseAr}
                </div>
              </div>

              {/* Live Elapsed & Remaining Timer Card (180 seconds max) */}
              {canRecordOrSubmit && (
                <div
                  data-spelling-timer-panel="true"
                  className="p-4 sm:p-5 rounded-2xl bg-white border-2 border-slate-200 space-y-3"
                >
                  <div className="grid grid-cols-2 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-[11px] sm:text-xs font-bold text-slate-500">
                        الوقت المسجّل
                      </div>
                      <div
                        data-spelling-elapsed-timer="true"
                        className="text-xl sm:text-2xl font-black text-slate-900 tabular-nums mt-0.5"
                      >
                        {formatRecordingDuration(elapsedSec)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                      <div className="text-[11px] sm:text-xs font-bold text-amber-800">
                        المدة المتبقية
                      </div>
                      <div
                        data-spelling-remaining-timer="true"
                        className="text-xl sm:text-2xl font-black text-amber-900 tabular-nums mt-0.5"
                      >
                        {formatRecordingDuration(remainingSec)}
                      </div>
                    </div>
                  </div>
                  <div className="w-full h-3 bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 rounded-full ${
                        isRecording ? 'bg-rose-500' : 'bg-slate-400'
                      }`}
                      style={{ width: `${recordingProgressPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 tabular-nums">
                    <span>٠:٠٠</span>
                    <span>الحد الأقصى: ٠٣:٠٠ (١٨٠ ثانية)</span>
                  </div>
                </div>
              )}

              {/* Active Controls only when unlocked */}
              {canRecordOrSubmit ? (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    {!isRecording ? (
                      <button
                        type="button"
                        data-spelling-record-start="true"
                        disabled={submitBusy}
                        onClick={() => void handleStartRecording()}
                        className="w-full sm:flex-1 min-h-[58px] px-6 py-4 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-base sm:text-lg font-extrabold flex items-center justify-center gap-2.5 shadow-md cursor-pointer active:scale-[0.98]"
                      >
                        <Mic className="w-6 h-6 shrink-0" />
                        <span>
                          {pendingRecording
                            ? 'إعادة التسجيل من جديد'
                            : activeTask.status === 're_record_requested'
                            ? 'سجّل قراءة جديدة الآن'
                            : 'بدء التسجيل'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        data-spelling-record-stop="true"
                        onClick={handleStopRecording}
                        className="w-full sm:flex-1 min-h-[58px] px-6 py-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-base sm:text-lg font-extrabold flex items-center justify-center gap-2.5 shadow-md cursor-pointer tabular-nums active:scale-[0.98]"
                      >
                        <Square className="w-6 h-6 shrink-0 text-rose-400 fill-rose-400" />
                        <span>
                          إيقاف التسجيل ({formatRecordingDuration(elapsedSec)} / ٠٣:٠٠)
                        </span>
                      </button>
                    )}

                    {isRecording && (
                      <span className="inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-extrabold text-rose-700 shrink-0">
                        <span className="w-3 h-3 rounded-full bg-rose-600 animate-pulse" />
                        جارٍ تسجيل صوتك الآن...
                      </span>
                    )}
                  </div>

                  {/* Pre-Submit Local Preview + Delete + Re-record + Send */}
                  {pendingRecording && !isRecording && (
                    <div
                      data-spelling-pending-preview="true"
                      className="p-4 rounded-2xl bg-white border-2 border-slate-200 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700 tabular-nums">
                        <span>
                          استمع إلى تسجيلك قبل الإرسال (
                          {toArabicDigits(Math.round(pendingRecording.durationSec))} ث ·{' '}
                          {formatRecordingSizeMb(pendingRecording.sizeBytes)})
                        </span>
                        <span className="text-amber-700">
                          محفوظ مؤقتًا — لم يُرسل للمعلمة بعد
                        </span>
                      </div>

                      <audio
                        controls
                        playsInline
                        preload="metadata"
                        src={pendingRecording.previewUrl}
                        onPlay={() => {
                          audioService.stopAllSpeech();
                          setIsLocalPreviewPlaying(true);
                        }}
                        onPause={() => setIsLocalPreviewPlaying(false)}
                        onEnded={() => setIsLocalPreviewPlaying(false)}
                        className="w-full h-11"
                      />

                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <button
                          type="button"
                          data-spelling-submit-btn="true"
                          disabled={submitBusy || !onSubmitManualTask}
                          onClick={() => void handleSubmitRecordingToTeacher()}
                          className="min-h-[46px] flex-1 sm:flex-none px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                        >
                          {submitBusy ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                              <span>جارٍ الرفع والإرسال للمعلمة...</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-4 h-4 shrink-0" />
                              <span>إرسال التسجيل للمعلمة</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          data-spelling-delete-pending-btn="true"
                          disabled={submitBusy}
                          onClick={handleDeletePendingRecording}
                          className="min-h-[46px] px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 text-rose-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" />
                          <span>حذف التسجيل</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Recovery action if cloud upload succeeded but submit confirmation failed transiently */}
                  {!pendingRecording &&
                    !isRecording &&
                    hasUnsubmittedUploadedAttempt && (
                      <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-2.5">
                        <p className="text-xs font-bold text-amber-900">
                          تم رفع تسجيلك الجديد بنجاح لكن لم يكتمل تأكيد الإرسال للمعلمة بعد. اضغط على الزر التالي لإرسال التسجيل الآن:
                        </p>
                        <button
                          type="button"
                          data-spelling-submit-btn="true"
                          disabled={submitBusy || !onSubmitManualTask}
                          onClick={() => void handleSubmitRecordingToTeacher()}
                          className="min-h-[44px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                        >
                          {submitBusy ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                          <span>تأكيد إرسال التسجيل المرفوع للمعلمة</span>
                        </button>
                      </div>
                    )}
                </div>
              ) : (
                <div
                  data-spelling-locked-recording="true"
                  className="p-4 rounded-2xl bg-white border border-slate-200 flex items-start gap-3 text-xs sm:text-sm text-slate-700 font-semibold leading-relaxed"
                >
                  <Lock className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    {activeTask.status === 'teacher_approved'
                      ? 'تم تقييم تسجيلك بـ «متقن» واعتماده من المعلمة. التسجيل مقفل الآن وتبقى محاولاتك محفوظة للاستماع.'
                      : activeTask.status === 'needs_practice'
                      ? 'راجعت المعلمة تسجيلك (يحتاج تدريبًا). التسجيل مقفل حاليًا ويمكنك الاستماع لتسجيلك وملاحظة المعلمة أو الانتظار حتى تطلب المعلمة إعادة التسجيل.'
                      : 'تم إرسال تسجيلك للمعلمة وتم قفله الآن بانتظار المراجعة. لا يمكن استبدال التسجيل إلا إذا طلبت المعلمة إعادة التسجيل.'}
                  </span>
                </div>
              )}

              {submitSuccessMsg && (
                <div
                  role="status"
                  className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs sm:text-sm font-bold flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{submitSuccessMsg}</span>
                </div>
              )}

              {recorderError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{recorderError}</span>
                </div>
              )}

              {/* Preserved Cloud Attempts Playback List */}
              {(attemptsList.length > 0 || activeTask.recording?.hasRecording) && (
                <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                    <History className="w-4 h-4 shrink-0" />
                    <span>
                      التسجيلات المحفوظة ({toArabicDigits(Math.max(1, attemptsList.length))})
                    </span>
                  </div>

                  {attemptsList.length > 0 ? (
                    <div className="space-y-2">
                      {attemptsList.map((att) => {
                        const attKey = `self_${activeDay}_spelling_att${att.attemptNumber}`;
                        const isPlaying =
                          playbackState.status === 'playing' &&
                          playbackState.key === attKey;
                        const isLoading =
                          playbackState.status === 'loading' &&
                          playbackState.key === attKey;
                        return (
                          <div
                            key={att.attemptNumber}
                            className="p-3 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5 text-xs">
                              <div className="font-extrabold text-slate-900 flex flex-wrap items-center gap-2">
                                <span>المحاولة {toArabicDigits(att.attemptNumber)}</span>
                                {att.evaluation && (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                                      att.evaluation === 'mastered'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : att.evaluation === 're_record'
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-sky-100 text-sky-800'
                                    }`}
                                  >
                                    {getSpellingEvaluationLabel(att.evaluation)}
                                  </span>
                                )}
                              </div>
                              <div className="text-slate-500 tabular-nums">
                                {toArabicDigits(Math.round(att.durationSec))} ث ·{' '}
                                {formatRecordingSizeMb(att.sizeBytes)} ·{' '}
                                {formatArabicDateTime(att.submittedAt || att.uploadedAt)}
                              </div>
                              {att.teacherNote && (
                                <div className="text-slate-700 font-semibold">
                                  ملاحظة: {att.teacherNote}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              disabled={isLoading}
                              onClick={() =>
                                void handleToggleCloudPlayback(att.attemptNumber)
                              }
                              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                            >
                              {isLoading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : isPlaying ? (
                                <Square className="w-3.5 h-3.5" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isPlaying ? 'إيقاف' : 'استماع'}
                              </span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : activeTask.recording?.hasRecording ? (
                    <div className="p-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-slate-700 tabular-nums">
                        تسجيل محفوظ ({toArabicDigits(Math.round(activeTask.recording.durationSec))} ث ·{' '}
                        {formatRecordingSizeMb(activeTask.recording.sizeBytes)})
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleToggleCloudPlayback()}
                        className="px-3.5 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>استماع</span>
                      </button>
                    </div>
                  ) : null}

                  {playbackState.status === 'error' &&
                    playbackState.key?.startsWith(`self_${activeDay}_spelling`) && (
                      <p className="text-xs font-bold text-rose-700">
                        {playbackState.error}
                      </p>
                    )}
                </div>
              )}

              {/* Review History Log */}
              {reviewHistoryList.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <div className="text-xs font-extrabold text-slate-600">
                    سجل مراجعات المعلمة ({toArabicDigits(reviewHistoryList.length)})
                  </div>
                  <div className="space-y-1.5">
                    {reviewHistoryList.map((rev, idx) => (
                      <div
                        key={`${rev.attemptNumber}_${rev.reviewedAt}_${idx}`}
                        className="p-2.5 rounded-xl bg-white/80 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-extrabold text-slate-900">
                            محاولة {toArabicDigits(rev.attemptNumber)} —{' '}
                            {getSpellingEvaluationLabel(rev.decision)}
                          </span>
                          {rev.teacherNote && (
                            <span className="text-slate-700"> · {rev.teacherNote}</span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-500 tabular-nums">
                          {rev.reviewedBy} · {formatArabicDateTime(rev.reviewedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

      {/* Slide 3: Completion & Day Review Status Summary */}
      {hasAnyOpenDay &&
        currentDayLesson &&
        activeDay !== null &&
        currentSlide.id === 'completion' && (
          <div
            className="w-full max-w-md mx-auto text-center space-y-6 py-4"
            data-spelling-slide="completion"
          >
            <div
              className="w-20 h-20 mx-auto rounded-3xl flex items-center justify-center text-white shadow-xl"
              style={{
                background: `linear-gradient(135deg, ${theme.primaryColor}, ${theme.accentColor})`,
              }}
            >
              <Award className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h3 className="text-2xl font-black text-slate-900 font-display">
                أحسنت يا {student.name}!
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                {requiresRecording
                  ? `أنهيت استعراض درس التهجي لليوم ${toArabicDigits(activeDay)} في ${theme.nameAr}. يمكنك العودة لصفحة الفصل أو الرجوع للشريحة السابقة لتسجيل قراءتك.`
                  : `أنهيت مشاهدة درس التهجي لليوم ${toArabicDigits(activeDay)} في ${theme.nameAr}. لا يتطلب هذا اليوم تسجيلًا صوتيًا.`}
              </p>
            </div>

            <div
              className={`p-4 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 ${
                activeTask.status === 'teacher_approved' ||
                activeTask.status === 'auto_approved'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : activeTask.status === 'needs_practice'
                  ? 'bg-sky-50 border-sky-200 text-sky-900'
                  : activeTask.status === 're_record_requested'
                  ? 'bg-rose-50 border-rose-200 text-rose-800'
                  : activeTask.status === 'pending_review'
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>حالة اليوم: {getStatusLabel(activeTask.status)}</span>
            </div>
          </div>
        )}
    </SlideLessonContainer>
  );
};
