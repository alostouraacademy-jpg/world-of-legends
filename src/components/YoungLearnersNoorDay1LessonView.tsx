import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  ImageIcon,
  Loader2,
  Lock,
  MessageSquareText,
  Mic,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  Star,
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
  getYoungLearnersNoorDay1Config,
  isYoungLearnersClassroom,
  type NoorDay1VideoStep,
} from '../data/noorYoungLearnersDay1';
import type {
  ManualTaskSubmitRequest,
  ManualTaskSubmitResponse,
  RecordingUploadResponse,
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
import { markNoorDay1ReviewSeen } from '../services/studentFirestoreService';
import type { StudentRecord, TaskProgress } from '../types/academy';
import { SlideLessonContainer } from './SlideLessonContainer';
import {
  getSpellingClassroomTheme,
  getSpellingEvaluationLabel,
} from './SpellingLessonView';
import {
  AcademyDayGateNotice,
  getAcademyDayAccessMode,
  isAcademyDayAccessAllowed,
  type AcademyDayGateProps,
} from './AcademyDayGate';

type NoorSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'noor' }
>['submission'];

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

export interface YoungLearnersNoorDay1LessonViewProps
  extends AcademyDayGateProps {
  student: StudentRecord;
  isSupervisorPreview?: boolean;
  onUploadRecording?: (
    subjectId: RecordingSubjectId,
    pending: PendingLocalRecording
  ) => Promise<RecordingUploadResponse>;
  onSubmitManualTask?: (
    subjectId: 'noor' | 'quran' | 'spelling',
    submission: NoorSubmissionPayload,
    dayOverride?: number
  ) => Promise<ManualTaskSubmitResponse>;
  onMarkNotificationSeen?: (reviewedAt: string) => void;
  onClose: () => void;
}

export const YoungLearnersNoorDay1LessonView: React.FC<
  YoungLearnersNoorDay1LessonViewProps
> = ({
  student,
  isSupervisorPreview,
  academySettings,
  academySettingsLoaded,
  academySettingsError,
  onRetryAcademySettings,
  onUploadRecording,
  onSubmitManualTask,
  onMarkNotificationSeen,
  onClose,
}) => {
  const gateProps: AcademyDayGateProps = {
    academySettings,
    academySettingsLoaded,
    academySettingsError,
    onRetryAcademySettings,
    isSupervisorPreview,
  };
  const isAllowedClassroom = isYoungLearnersClassroom(student.classroomId);
  const isOceanClassroom = student.classroomId === 'ocean';
  const lessonConfig = useMemo(
    () => getYoungLearnersNoorDay1Config(student.classroomId),
    [student.classroomId]
  );
  const theme = getSpellingClassroomTheme(student.classroomId);
  const day = 1;
  const gateMode = getAcademyDayAccessMode(gateProps);
  const isDay1Allowed = isAcademyDayAccessAllowed(day, gateProps);
  const activeTask: TaskProgress = useMemo(
    () => student.days[1]?.noor ?? { status: 'not_started' },
    [student.days]
  );

  const isTaskLocked = Boolean(
    activeTask.spellingLocked ||
      activeTask.status === 'pending_review' ||
      activeTask.status === 'teacher_approved' ||
      activeTask.status === 'needs_practice'
  );
  const canRecordOrSubmit = isAllowedClassroom && isDay1Allowed && !isTaskLocked;

  const attemptsList = useMemo(
    () => activeTask.attempts ?? [],
    [activeTask.attempts]
  );
  const reviewHistoryList = activeTask.reviewHistory ?? [];

  const latestAttempt = useMemo(() => {
    if (attemptsList.length === 0) return undefined;
    return attemptsList[attemptsList.length - 1];
  }, [attemptsList]);

  const hasUnsubmittedUploadedAttempt = Boolean(
    canRecordOrSubmit &&
      activeTask.recording?.hasRecording &&
      (activeTask.status === 'not_started' ||
        (activeTask.status === 're_record_requested' &&
          latestAttempt &&
          !latestAttempt.evaluation))
  );

  const [pendingRecording, setPendingRecording] =
    useState<PendingLocalRecording | null>(() =>
      recordingService.getPendingRecording(student.id, day, 'noor')
    );

  // Child must watch video(s) first and confirm completion manually (no countdown timer)
  const [confirmedVideoIds, setConfirmedVideoIds] = useState<{
    alif: boolean;
    baa: boolean;
  }>({ alif: false, baa: false });

  const hasPriorActivity = Boolean(
    activeTask.status !== 'not_started' ||
      attemptsList.length > 0 ||
      Boolean(activeTask.recording?.hasRecording) ||
      Boolean(pendingRecording)
  );

  const canEnterBaaVideoStage = Boolean(
    isSupervisorPreview || confirmedVideoIds.alif || hasPriorActivity
  );

  const canEnterRecordingStage = Boolean(
    isSupervisorPreview ||
      hasPriorActivity ||
      (isOceanClassroom
        ? confirmedVideoIds.alif && confirmedVideoIds.baa
        : confirmedVideoIds.alif)
  );

  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(() => {
    if (activeTask.spellingEvaluation) {
      return isOceanClassroom ? 2 : 1;
    }
    return 0;
  });

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recorderError, setRecorderError] = useState('');
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitSuccessMsg, setSubmitSuccessMsg] = useState('');
  const [imageLoadErrors, setImageLoadErrors] = useState<Record<string, boolean>>({});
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
  const announcedEvalRef = useRef<string | null>(null);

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
    setConfirmedVideoIds({ alif: false, baa: false });
    setImageLoadErrors({});
    setPendingRecording(
      recordingService.getPendingRecording(student.id, day, 'noor')
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id, student.classroomId]);

  // Mark notification seen when student opens evaluated Noor Day 1
  useEffect(() => {
    if (!isAllowedClassroom || isSupervisorPreview) return;
    const evalStamp =
      activeTask.reviewedAt ||
      activeTask.updatedAt ||
      (reviewHistoryList.length > 0
        ? reviewHistoryList[reviewHistoryList.length - 1]?.reviewedAt
        : undefined);
    if (activeTask.spellingEvaluation && evalStamp) {
      markNoorDay1ReviewSeen(student.id, evalStamp);
      onMarkNotificationSeen?.(evalStamp);
    }
  }, [
    isAllowedClassroom,
    isSupervisorPreview,
    student.id,
    activeTask.spellingEvaluation,
    activeTask.reviewedAt,
    activeTask.updatedAt,
    reviewHistoryList,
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
    if (!isMountedRef.current || !canRecordOrSubmit || submitBusy) {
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
          0.5,
          (Date.now() - recordingStartedAtRef.current) / 1000
        );
        const realMimeType = (
          mr.mimeType ||
          preferredMimeType ||
          recordedChunks[0]?.type ||
          ''
        ).trim();
        const blob = new Blob(recordedChunks, {
          type: realMimeType || 'audio/mp4',
        });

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
          day,
          subjectId: 'noor',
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
    if (submitBusy) return;
    setIsLocalPreviewPlaying(false);
    recordingService.clearPendingRecording(student.id, day, 'noor');
    setPendingRecording(null);
    setRecorderError('');
    setSubmitSuccessMsg('');
  };

  const handleSubmitRecordingToTeacher = async () => {
    if (!canRecordOrSubmit || submitBusy) return;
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
        await onUploadRecording('noor', uploadingState);
        if (!isMountedRef.current) return;
        setPendingRecording(null);
      } else if (!hasUnsubmittedUploadedAttempt) {
        throw new Error(
          isOceanClassroom
            ? 'يرجى تسجيل قراءة حرفي الألف والباء أولًا قبل الإرسال للمعلمة.'
            : 'يرجى تسجيل قراءة حرف الألف أولًا قبل الإرسال للمعلمة.'
        );
      }

      const submitRes = await onSubmitManualTask(
        'noor',
        { confirmedComplete: true, mode: 'young_learners_day1_v1' },
        day
      );
      if (!isMountedRef.current) return;

      audioService.playSuccess();
      audioService.playCatalogClip('submit_homework');
      setSubmitSuccessMsg(
        submitRes.feedback ||
          'تم إرسال تسجيل نور البيان للمعلمة بنجاح، وتم قفل التسجيل بانتظار المراجعة.'
      );
    } catch (err) {
      if (!isMountedRef.current) return;
      if (pendingRecording) {
        const latestPending = recordingService.getPendingRecording(
          student.id,
          day,
          'noor'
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
    const suffix =
      typeof attemptNumber === 'number' ? `_att${attemptNumber}` : '';
    const key = `self_${day}_noor${suffix}`;
    if (playbackState.status === 'playing' && playbackState.key === key) {
      recordingService.stopPlayback();
      return;
    }
    audioService.stopAll();
    try {
      await recordingService.playCloudRecording({
        day,
        subjectId: 'noor',
        attemptNumber,
      });
    } catch {
      // Handled via playbackState listener
    }
  };

  const slides = useMemo(() => {
    if (isOceanClassroom) {
      const alifVideo = lessonConfig.videos[0];
      const baaVideo = lessonConfig.videos[1];
      return [
        {
          id: 'video_alif' as const,
          title: 'مشاهدة فيديو حرف الألف',
          subtitle: 'الشريحة الأولى: شاهد فيديو حرف الألف كاملًا ثم انتقل إلى فيديو الباء',
          videoStep: alifVideo,
        },
        {
          id: 'video_baa' as const,
          title: 'مشاهدة فيديو حرف الباء',
          subtitle: 'الشريحة الثانية: شاهد فيديو حرف الباء كاملًا ثم انتقل إلى التسجيل',
          videoStep: baaVideo,
        },
        {
          id: 'recording' as const,
          title: lessonConfig.recordingHeadingAr,
          subtitle: lessonConfig.recordingInstructionAr,
        },
        {
          id: 'completion' as const,
          title: 'ملخص اليوم الأول في نور البيان',
          subtitle: 'متابعة حالة التسليم والنجوم وتقييم المعلمة لليوم الأول',
        },
      ];
    }

    return [
      {
        id: 'video' as const,
        title: 'مشاهدة فيديو حرف الألف',
        subtitle: 'شاهد الفيديو كاملًا أولًا ثم اضغط على زر الانتقال إلى التسجيل',
        videoStep: lessonConfig.videos[0],
      },
      {
        id: 'recording' as const,
        title: 'لوحة حرف الألف والتسجيل الصوتي',
        subtitle: lessonConfig.recordingInstructionAr,
      },
      {
        id: 'completion' as const,
        title: 'ملخص اليوم الأول في نور البيان',
        subtitle: 'متابعة حالة التسليم والنجوم وتقييم المعلمة لليوم الأول',
      },
    ];
  }, [isOceanClassroom, lessonConfig]);

  const totalSlides = isAllowedClassroom ? slides.length : 1;
  const safeSlideIndex = isAllowedClassroom
    ? Math.max(0, Math.min(totalSlides - 1, currentSlideIndex))
    : 0;
  const currentSlide = slides[safeSlideIndex] || slides[0];

  // Announce evaluation clip once when entering recording slide with evaluation
  useEffect(() => {
    if (!isAllowedClassroom || isSupervisorPreview) return;
    if (currentSlide.id !== 'recording') return;
    if (isRecording || isLocalPreviewPlaying || isAnyCloudSelfPlayingOrLoading) {
      return;
    }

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

    const announceToken = `${student.id}:noor:1:${
      isMastered ? 'mastered' : 're_record'
    }:${evalStamp}`;
    if (announcedEvalRef.current === announceToken) return;
    announcedEvalRef.current = announceToken;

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
    isAllowedClassroom,
    isSupervisorPreview,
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

  const handleConfirmVideoAndContinue = (
    videoId: NoorDay1VideoStep['id'],
    nextSlideIndex: number
  ) => {
    audioService.playClick();
    setConfirmedVideoIds((prev) => ({
      ...prev,
      [videoId]: true,
    }));
    setCurrentSlideIndex(nextSlideIndex);
  };

  const handlePrev = () => {
    if (safeSlideIndex > 0) {
      audioService.playClick();
      setCurrentSlideIndex((prev) => Math.max(0, prev - 1));
    }
  };

  const canAdvanceCurrentSlide = (() => {
    if (!isAllowedClassroom || !isDay1Allowed) return false;
    if (currentSlide.id === 'video') return canEnterRecordingStage;
    if (currentSlide.id === 'video_alif') return canEnterBaaVideoStage;
    if (currentSlide.id === 'video_baa') return canEnterRecordingStage;
    return true;
  })();

  const handleNext = () => {
    if (!canAdvanceCurrentSlide) return;
    if (safeSlideIndex < totalSlides - 1) {
      audioService.playClick();
      setCurrentSlideIndex((prev) => Math.min(totalSlides - 1, prev + 1));
    } else {
      audioService.playSuccess();
      onClose();
    }
  };

  return (
    <SlideLessonContainer
      titleAr={`نور البيان — اليوم ${toArabicDigits(1)} (${lessonConfig.titleAr})`}
      subtitleAr={currentSlide.subtitle}
      currentSlideIndex={safeSlideIndex}
      totalSlides={totalSlides}
      onPrev={handlePrev}
      onNext={handleNext}
      canPrev={isAllowedClassroom && isDay1Allowed && safeSlideIndex > 0}
      canNext={canAdvanceCurrentSlide}
      isLastSlide={!isAllowedClassroom || !isDay1Allowed || safeSlideIndex === totalSlides - 1}
      primaryColor={theme.primaryColor}
      accentColor={theme.accentColor}
      classroomNameAr={theme.nameAr}
      onClose={onClose}
    >
      {!isAllowedClassroom ? (
        <div className="w-full max-w-lg mx-auto p-8 rounded-3xl border-2 border-amber-300 bg-amber-50 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-amber-700 mx-auto" />
          <h3 className="text-lg font-extrabold text-slate-900">
            هذا العرض مخصص لفصلي الصغرى فقط (العسل KG1 والمحيط KG2)
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      ) : !isDay1Allowed ? (
        <div className="w-full py-6">
          <AcademyDayGateNotice
            mode={gateMode}
            day={1}
            subjectLabelAr={`نور البيان — ${theme.nameAr}`}
            errorMessage={academySettingsError}
            onRetry={onRetryAcademySettings}
            onClose={onClose}
          />
        </div>
      ) : (
        <>
          {/* Evaluation banner (visible on all slides once teacher reviews) */}
          {(activeTask.spellingEvaluation || activeTask.teacherNote) && (
            <div
              data-noor-day1-evaluation-banner={
                activeTask.spellingEvaluation ?? 'note'
              }
              className={`w-full max-w-2xl mb-5 p-4 sm:p-5 rounded-3xl border-2 space-y-2 ${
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
                    بواسطة {getTeacherNoteAuthorLabel(activeTask, student.classroomId, 'noor')}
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

          {/* VIDEO SLIDE(S): Honey = 1 slide ('video'), Ocean = 2 sequential slides ('video_alif' -> 'video_baa') */}
          {(currentSlide.id === 'video' ||
            currentSlide.id === 'video_alif' ||
            currentSlide.id === 'video_baa') &&
            currentSlide.videoStep && (() => {
              const videoStep = currentSlide.videoStep;
              const nextSlideIndex = safeSlideIndex + 1;
              const isConfirmed = Boolean(confirmedVideoIds[videoStep.id]);
              const isReadyNext =
                currentSlide.id === 'video_alif'
                  ? canEnterBaaVideoStage
                  : canEnterRecordingStage;
              const confirmAttrValue =
                currentSlide.id === 'video' ? 'true' : videoStep.id;
              const nextPromptHeading =
                currentSlide.id === 'video_alif'
                  ? isReadyNext
                    ? 'الخطوة التالية: فيديو حرف الباء جاهز'
                    : 'بعد الانتهاء من مشاهدة فيديو الألف كاملًا:'
                  : isReadyNext
                  ? 'الخطوة التالية: مرحلة التسجيل الصوتي جاهزة'
                  : currentSlide.id === 'video_baa'
                  ? 'بعد الانتهاء من مشاهدة فيديو الباء كاملًا:'
                  : 'بعد الانتهاء من مشاهدة الفيديو كاملًا:';
              const nextPromptDesc =
                currentSlide.id === 'video_alif'
                  ? 'اضغط على الزر لتأكيد إكمال فيديو الألف والانتقال إلى فيديو حرف الباء.'
                  : isOceanClassroom
                  ? 'اضغط على الزر لفتح لوحتي حرف الألف وحرف الباء معًا وبدء تسجيل صوتك وإرساله للمعلمة.'
                  : 'اضغط على الزر لفتح لوحة حرف الألف والأسد وبدء تسجيل صوتك وإرساله للمعلمة.';

              return (
                <div
                  className="w-full max-w-2xl mx-auto space-y-5 flex flex-col items-center"
                  data-noor-day1-slide={currentSlide.id}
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
                          {videoStep.titleAr}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600">
                          {lessonConfig.subtitleAr} · {videoStep.letterLabelAr}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="w-full space-y-4">
                    <div
                      className={`relative w-full aspect-video rounded-2xl overflow-hidden shadow-lg border-2 ${theme.cardBorderClass} bg-slate-950`}
                    >
                      <iframe
                        key={videoStep.googleDriveFileId}
                        src={videoStep.googleDrivePreviewUrl}
                        title={videoStep.titleAr}
                        className="w-full h-full border-0"
                        allow="autoplay; fullscreen; picture-in-picture"
                        allowFullScreen
                      />
                    </div>

                    <div
                      className={`p-4 rounded-2xl border ${theme.cardBorderClass} ${theme.cardSurfaceClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                    >
                      <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed">
                        {videoStep.descriptionAr}
                      </p>
                      <a
                        href={videoStep.googleDriveVideoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-noor-day1-external-video="true"
                        className="px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white shadow-sm inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 shrink-0 cursor-pointer"
                        style={{ backgroundColor: theme.buttonBgColor }}
                      >
                        <ExternalLink className="w-4 h-4 shrink-0" />
                        <span>فتح الفيديو في نافذة مستقلة</span>
                      </a>
                    </div>

                    {/* Explicit Manual Video-Completion Confirmation Button (No Countdown Timer) */}
                    <div className="p-5 rounded-3xl bg-white border-2 border-emerald-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                          {nextPromptHeading}
                        </h4>
                        <p className="text-xs text-slate-600">{nextPromptDesc}</p>
                        {isConfirmed && (
                          <p className="text-xs font-bold text-emerald-700">
                            تم تأكيد مشاهدة هذا الفيديو بنجاح
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        data-noor-day1-confirm-video={confirmAttrValue}
                        onClick={() =>
                          handleConfirmVideoAndContinue(
                            videoStep.id,
                            nextSlideIndex
                          )
                        }
                        className="min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer shrink-0 active:scale-[0.98]"
                      >
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <span>{videoStep.confirmButtonLabelAr}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })()}

          {/* RECORDING SLIDE: Honey = large Alif board; Ocean = large Alif + Baa boards together + Full Voice Recording Stage */}
          {currentSlide.id === 'recording' && (
            <div
              className="w-full max-w-3xl mx-auto space-y-6"
              data-noor-day1-slide="recording"
            >
              {!canEnterRecordingStage ? (
                <div
                  data-noor-day1-video-gate-locked="true"
                  className="p-6 rounded-3xl bg-amber-50 border-2 border-amber-300 text-center space-y-4"
                >
                  <Lock className="w-10 h-10 text-amber-700 mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                      {isOceanClassroom
                        ? 'يجب تأكيد مشاهدة فيديو الألف وفيديو الباء أولًا قبل بدء التسجيل'
                        : 'يجب تأكيد مشاهدة الفيديو كاملًا أولًا قبل بدء التسجيل'}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-700">
                      ارجع إلى شريحة الفيديو واضغط على زر تأكيد إكمال المشاهدة للانتقال إلى مرحلة التسجيل.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCurrentSlideIndex(0)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-extrabold cursor-pointer"
                  >
                    العودة إلى الفيديو
                  </button>
                </div>
              ) : (
                <>
                  {/* Large Prominent Letter Board(s) visible throughout recording */}
                  <div
                    data-noor-day1-image-card="true"
                    className={`p-4 sm:p-5 rounded-3xl border-2 ${theme.cardBorderClass} bg-white shadow-md space-y-4`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex items-center gap-2">
                        <ImageIcon className="w-5 h-5 text-amber-600 shrink-0" />
                        <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
                          {lessonConfig.titleAr}
                        </h3>
                      </div>
                      <span className="text-xs font-bold text-slate-500">
                        {isOceanClassroom
                          ? 'تظهر اللوحتان واضحتين وكبيرتين أمامك طوال وقت التسجيل'
                          : 'تظهر اللوحة واضحة أمامك طوال وقت التسجيل'}
                      </span>
                    </div>

                    <div
                      className={
                        isOceanClassroom
                          ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                          : 'w-full'
                      }
                    >
                      {lessonConfig.recordingImages.map((imgAsset, idx) => {
                        const hasLoadError = Boolean(
                          imageLoadErrors[imgAsset.id]
                        );
                        return (
                          <div
                            key={imgAsset.id}
                            data-noor-day1-board={imgAsset.id}
                            className="space-y-2"
                          >
                            {isOceanClassroom && (
                              <div className="flex items-center justify-between px-1 text-xs sm:text-sm font-extrabold text-slate-800">
                                <span>
                                  {toArabicDigits(idx + 1)}. {imgAsset.titleAr}
                                </span>
                                <span className="text-slate-500">
                                  ({imgAsset.letterGlyph})
                                </span>
                              </div>
                            )}

                            {!hasLoadError ? (
                              <div className="w-full rounded-2xl overflow-hidden bg-sky-50 border border-slate-200 flex items-center justify-center">
                                <img
                                  src={imgAsset.imageUrl}
                                  alt={imgAsset.imageAlt}
                                  referrerPolicy="no-referrer"
                                  data-noor-day1-image="true"
                                  data-noor-day1-image-letter={imgAsset.id}
                                  onError={() =>
                                    setImageLoadErrors((prev) => ({
                                      ...prev,
                                      [imgAsset.id]: true,
                                    }))
                                  }
                                  className={
                                    isOceanClassroom
                                      ? 'w-full h-auto max-h-[380px] object-contain mx-auto block'
                                      : 'w-full max-h-[460px] object-contain mx-auto block'
                                  }
                                />
                              </div>
                            ) : (
                              <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200 text-center space-y-2">
                                <div className="text-5xl font-black text-amber-900">
                                  {imgAsset.letterGlyph}
                                </div>
                                <p className="text-xs font-bold text-amber-800">
                                  تعذر عرض صورة اللوحة حاليًا — تأكد من وجود الملف في{' '}
                                  {imgAsset.imageUrl}
                                </p>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Voice Recording Panel (Spelling Approved Mechanism + Noor Stars Policy) */}
                  <div
                    data-noor-day1-recorder="true"
                    data-noor-day1-recording-locked={isTaskLocked ? 'true' : 'false'}
                    className={`p-5 sm:p-6 rounded-3xl border-2 ${theme.cardBorderClass} ${theme.cardSurfaceClass} space-y-4 shadow-xs`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-base sm:text-lg font-extrabold text-slate-900 font-display flex items-center gap-2">
                          <Mic className="w-5 h-5 text-rose-600 shrink-0" />
                          <span>تسجيل صوت الطالب — اليوم الأول</span>
                        </h4>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {isOceanClassroom
                            ? 'سجّل قراءة حرفي الألف والباء مع الحركات، ثم استمع لتسجيلك ويمكنك الإعادة قبل الإرسال'
                            : 'سجّل قراءة حرف الألف مع الحركات، ثم استمع لتسجيلك ويمكنك الإعادة قبل الإرسال'}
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

                {/* Noor Al-Bayan Stars & Badge Strip */}
                <div className="px-3.5 py-2.5 rounded-2xl bg-white/90 border border-amber-200 text-xs font-bold text-amber-900 flex items-center gap-2">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                  <span>
                    النجوم: +١ نجمة عند الإرسال الأول · +١ نجمة ووسام «قارئ نور البيان» عند تقييم «متقن».
                  </span>
                </div>

                {canRecordOrSubmit ? (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                      {!isRecording ? (
                        <button
                          type="button"
                          data-noor-day1-record-start="true"
                          disabled={submitBusy || isSupervisorPreview}
                          onClick={() => void handleStartRecording()}
                          className="min-h-[48px] px-5 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm sm:text-base font-extrabold flex items-center gap-2 shadow-sm cursor-pointer active:scale-[0.98]"
                        >
                          <Mic className="w-5 h-5 shrink-0" />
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
                          data-noor-day1-record-stop="true"
                          onClick={handleStopRecording}
                          className="min-h-[48px] px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm sm:text-base font-extrabold flex items-center gap-2 shadow-sm cursor-pointer tabular-nums"
                        >
                          <Square className="w-5 h-5 shrink-0 text-rose-400 fill-rose-400" />
                          <span>
                            إيقاف التسجيل ({formatRecordingDuration(elapsedSec)} / ٠٣:٠٠)
                          </span>
                        </button>
                      )}

                      {isRecording && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-700">
                          <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
                          جارٍ تسجيل صوتك الآن...
                        </span>
                      )}
                    </div>

                    {isSupervisorPreview && (
                      <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs font-bold text-indigo-900">
                        أنت في وضع المعاينة الإشرافية (للقراءة فقط). يظهر للطالب أزرار التسجيل والاستماع وإعادة التسجيل والإرسال للمعلمة.
                      </div>
                    )}

                    {/* Pre-Submit Local Playback + Delete/Re-record + Submit */}
                    {pendingRecording && !isRecording && (
                      <div
                        data-noor-day1-pending-preview="true"
                        className="p-4 rounded-2xl bg-white border-2 border-slate-200 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700 tabular-nums">
                          <span>
                            استمع إلى تسجيلك قبل الإرسال (
                            {toArabicDigits(
                              Math.round(pendingRecording.durationSec)
                            )}{' '}
                            ث · {formatRecordingSizeMb(pendingRecording.sizeBytes)})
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
                            data-noor-day1-submit-btn="true"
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
                            data-noor-day1-delete-pending-btn="true"
                            disabled={submitBusy}
                            onClick={handleDeletePendingRecording}
                            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 disabled:opacity-50 text-rose-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4 shrink-0" />
                            <span>حذف وإعادة التسجيل</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Recovery action if cloud upload succeeded but confirm submit failed transiently */}
                    {!pendingRecording &&
                      !isRecording &&
                      hasUnsubmittedUploadedAttempt && (
                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 space-y-2.5">
                          <p className="text-xs font-bold text-amber-900">
                            تم رفع تسجيلك الجديد بنجاح لكن لم يكتمل تأكيد الإرسال للمعلمة بعد. اضغط على الزر التالي لإرسال التسجيل الآن:
                          </p>
                          <button
                            type="button"
                            data-noor-day1-submit-btn="true"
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
                    data-noor-day1-locked-recording="true"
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
                {(attemptsList.length > 0 ||
                  activeTask.recording?.hasRecording) && (
                  <div className="pt-3 border-t border-slate-200/80 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700">
                      <History className="w-4 h-4 shrink-0" />
                      <span>
                        التسجيلات المحفوظة (
                        {toArabicDigits(Math.max(1, attemptsList.length))})
                      </span>
                    </div>

                    {attemptsList.length > 0 ? (
                      <div className="space-y-2">
                        {attemptsList.map((att) => {
                          const attKey = `self_${day}_noor_att${att.attemptNumber}`;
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
                                  <span>
                                    المحاولة {toArabicDigits(att.attemptNumber)}
                                  </span>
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
                                  {formatArabicDateTime(
                                    att.submittedAt || att.uploadedAt
                                  )}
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
                                  void handleToggleCloudPlayback(
                                    att.attemptNumber
                                  )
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
                                <span>{isPlaying ? 'إيقاف' : 'استماع'}</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ) : activeTask.recording?.hasRecording ? (
                      <div className="p-3 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-700 tabular-nums">
                          تسجيل محفوظ (
                          {toArabicDigits(
                            Math.round(activeTask.recording.durationSec)
                          )}{' '}
                          ث ·{' '}
                          {formatRecordingSizeMb(
                            activeTask.recording.sizeBytes
                          )}
                          )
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
                      playbackState.key?.startsWith(`self_${day}_noor`) && (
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
                      سجل مراجعات المعلمة (
                      {toArabicDigits(reviewHistoryList.length)})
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
                              <span className="text-slate-700">
                                {' '}
                                · {rev.teacherNote}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {rev.reviewedBy} ·{' '}
                            {formatArabicDateTime(rev.reviewedAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                  </div>
                </>
              )}
            </div>
          )}

          {/* COMPLETION SLIDE: Day 1 Summary */}
          {currentSlide.id === 'completion' && (
            <div
              className="w-full max-w-md mx-auto text-center space-y-6 py-4"
              data-noor-day1-slide="completion"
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
                  أنهيت درس نور البيان لليوم الأول (
                  {lessonConfig.titleAr}) في {theme.nameAr}.
                  يمكنك مراجعة حالة تقييم المعلمة ونجومك من لوحة الفصل.
                </p>
              </div>

              <div
                className={`p-4 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 ${
                  activeTask.status === 'teacher_approved'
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
                <Sparkles className="w-5 h-5 shrink-0" />
                <span>
                  حالة اليوم الأول:{' '}
                  {activeTask.spellingEvaluation
                    ? getSpellingEvaluationLabel(activeTask.spellingEvaluation)
                    : getStatusLabel(activeTask.status)}
                </span>
              </div>

              {typeof activeTask.awardedTier === 'number' &&
                activeTask.awardedTier > 0 && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-extrabold flex items-center justify-center gap-2">
                    <Clock className="w-4 h-4 shrink-0 hidden" />
                    <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                    <span>
                      {activeTask.awardedTier >= 2
                        ? 'حصلت على نجمة التسليم + نجمة الاعتماد ووسام «قارئ نور البيان»!'
                        : 'حصلت على نجمة التسليم (+١) وبانتظار تقييم المعلمة لنجمة الاعتماد.'}
                    </span>
                  </div>
                )}
            </div>
          )}
        </>
      )}
    </SlideLessonContainer>
  );
};
