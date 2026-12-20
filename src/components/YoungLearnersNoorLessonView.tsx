import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  ImageIcon,
  Loader2,
  Lock,
  MessageSquareText,
  Mic,
  RefreshCw,
  Send,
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
  getYoungLearnersNoorExtendedConfig,
  getYoungLearnersNoorMaxConfiguredDay,
  getYoungLearnersNoorShortLabel,
  type NoorLetterAsset,
} from '../data/noorYoungLearnersLetters';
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
import type { StudentRecord, TaskProgress } from '../types/academy';
import { SlideLessonContainer } from './SlideLessonContainer';
import { getSpellingClassroomTheme } from './SpellingLessonView';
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

export interface YoungLearnersNoorLessonViewProps extends AcademyDayGateProps {
  student: StudentRecord;
  dayIndex: number;
  isSupervisorPreview?: boolean;
  onSelectDay?: (day: number) => void | Promise<void>;
  onUploadRecording?: (
    subjectId: RecordingSubjectId,
    pending: PendingLocalRecording
  ) => Promise<RecordingUploadResponse>;
  onSubmitManualTask?: (
    subjectId: 'noor' | 'quran' | 'spelling',
    submission: NoorSubmissionPayload,
    dayOverride?: number
  ) => Promise<ManualTaskSubmitResponse>;
  onMarkNotificationSeen?: (day: number, reviewedAt: string) => void;
  onClose: () => void;
}

type LessonSlide =
  | {
      id: string;
      kind: 'video';
      title: string;
      subtitle: string;
      letterAsset: NoorLetterAsset;
      stepIndex: number;
    }
  | {
      id: 'recording';
      kind: 'recording';
      title: string;
      subtitle: string;
    };

export const YoungLearnersNoorLessonView: React.FC<
  YoungLearnersNoorLessonViewProps
> = ({
  student,
  dayIndex,
  isSupervisorPreview,
  academySettings,
  academySettingsLoaded,
  academySettingsError,
  onRetryAcademySettings,
  onSelectDay,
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

  const day = Math.round(dayIndex);
  const lessonConfig = useMemo(
    () => getYoungLearnersNoorExtendedConfig(student.classroomId, day),
    [student.classroomId, day]
  );
  const isOceanClassroom = lessonConfig?.classroomId === 'ocean';
  const theme = getSpellingClassroomTheme(student.classroomId);
  const gateMode = getAcademyDayAccessMode(gateProps);
  const isDayAllowed = isAcademyDayAccessAllowed(day, gateProps);
  const maxConfiguredDay = getYoungLearnersNoorMaxConfiguredDay(student.classroomId);

  const activeTask: TaskProgress = useMemo(
    () => student.days[day]?.noor ?? { status: 'not_started' },
    [student.days, day]
  );

  const isTaskLocked = Boolean(
    activeTask.status === 'pending_review' ||
      activeTask.status === 'teacher_approved'
  );
  const canRecordOrSubmit = Boolean(lessonConfig && isDayAllowed && !isTaskLocked);

  const hasUploadedRecording = Boolean(activeTask.recording?.hasRecording);
  const [pendingRecording, setPendingRecording] =
    useState<PendingLocalRecording | null>(() =>
      recordingService.getPendingRecording(student.id, day, 'noor')
    );

  const [confirmedVideoIds, setConfirmedVideoIds] = useState<Record<string, boolean>>({});
  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(0);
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

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const isMountedRef = useRef(true);
  const recorderAbortedRef = useRef(false);
  const recordingStartedAtRef = useRef(0);
  const timerIntervalRef = useRef<number | null>(null);
  const recordingSessionTokenRef = useRef(0);
  const notifiedReviewRef = useRef<string | null>(null);

  const clearRecordingTimer = () => {
    if (timerIntervalRef.current !== null) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
  };

  const stopAndReleaseStream = (targetStream?: MediaStream | null) => {
    const stream = targetStream ?? mediaStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track cleanup error
        }
      });
    }
    if (!targetStream || targetStream === mediaStreamRef.current) {
      mediaStreamRef.current = null;
    }
  };

  // Reset per-day local UI state cleanly when day or classroom changes
  useEffect(() => {
    recorderAbortedRef.current = true;
    clearRecordingTimer();
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      try {
        mr.stop();
      } catch {
        // ignore
      }
    }
    mediaRecorderRef.current = null;
    stopAndReleaseStream();
    chunksRef.current = [];
    recordingService.stopPlayback();
    setIsRecording(false);
    setElapsedSec(0);
    setRecorderError('');
    setSubmitSuccessMsg('');
    setImageLoadErrors({});
    setConfirmedVideoIds({});
    setIsLocalPreviewPlaying(false);
    setPendingRecording(recordingService.getPendingRecording(student.id, day, 'noor'));
    setCurrentSlideIndex(0);
  }, [student.id, student.classroomId, day]);

  useEffect(() => {
    const unsubscribe = recordingService.subscribePlaybackState((next) => {
      if (isMountedRef.current) {
        setPlaybackState(next);
      }
    });
    return () => {
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      recorderAbortedRef.current = true;
      clearRecordingTimer();
      const mr = mediaRecorderRef.current;
      if (mr && mr.state !== 'inactive') {
        try {
          mr.stop();
        } catch {
          // ignore
        }
      }
      mediaRecorderRef.current = null;
      stopAndReleaseStream();
      recordingService.stopPlayback();
    };
  }, []);

  useEffect(() => {
    if (
      activeTask.reviewedAt &&
      (activeTask.status === 'teacher_approved' ||
        activeTask.reviewDecision === 'return_for_review')
    ) {
      const key = `${day}_${activeTask.reviewedAt}`;
      if (notifiedReviewRef.current !== key) {
        notifiedReviewRef.current = key;
        onMarkNotificationSeen?.(day, activeTask.reviewedAt);
      }
    }
  }, [activeTask.reviewedAt, activeTask.status, activeTask.reviewDecision, day, onMarkNotificationSeen]);

  const slides: LessonSlide[] = useMemo(() => {
    if (!lessonConfig) return [];
    const list: LessonSlide[] = lessonConfig.letters.map((letterAsset, idx) => {
      const nextLetter = lessonConfig.letters[idx + 1];
      return {
        id: `video_${letterAsset.id}`,
        kind: 'video',
        title: letterAsset.videoTitleAr,
        subtitle: nextLetter
          ? `شاهد فيديو حرف ${letterAsset.nameAr} كاملًا ثم انتقل إلى فيديو حرف ${nextLetter.nameAr}`
          : `شاهد فيديو حرف ${letterAsset.nameAr} كاملًا ثم انتقل إلى لوحة القراءة والتسجيل الصوتي`,
        letterAsset,
        stepIndex: idx,
      };
    });

    list.push({
      id: 'recording',
      kind: 'recording',
      title: lessonConfig.recordingHeadingAr,
      subtitle: lessonConfig.recordingInstructionAr,
    });
    return list;
  }, [lessonConfig]);

  const hasPriorActivity = Boolean(
    activeTask.status !== 'not_started' ||
      hasUploadedRecording ||
      Boolean(pendingRecording)
  );

  const canEnterSlideIndex = (targetIdx: number): boolean => {
    if (isSupervisorPreview || hasPriorActivity) return true;
    if (!lessonConfig) return false;
    if (targetIdx <= 0) return true;
    for (let i = 0; i < targetIdx; i++) {
      const requiredLetter = lessonConfig.letters[i];
      if (requiredLetter && !confirmedVideoIds[requiredLetter.id]) {
        return false;
      }
    }
    return true;
  };

  const canEnterRecordingStage = canEnterSlideIndex(slides.length - 1);
  const safeSlideIndex = Math.min(
    Math.max(0, currentSlideIndex),
    Math.max(0, slides.length - 1)
  );
  const currentSlide = slides[safeSlideIndex];

  const handleConfirmVideoAndContinue = (letterId: string, nextSlideIdx: number) => {
    audioService.playClick();
    setConfirmedVideoIds((prev) => ({ ...prev, [letterId]: true }));
    setCurrentSlideIndex(Math.min(nextSlideIdx, slides.length - 1));
  };

  const handleStopRecording = () => {
    clearRecordingTimer();
    const mr = mediaRecorderRef.current;
    if (mr && mr.state !== 'inactive') {
      try {
        mr.stop();
      } catch {
        // ignore
      }
    }
    setIsRecording(false);
  };

  const handleStartRecording = async () => {
    if (!canRecordOrSubmit || submitBusy || isRecording) return;
    setRecorderError('');
    setSubmitSuccessMsg('');
    setIsLocalPreviewPlaying(false);
    recordingService.stopPlayback();
    audioService.stopAll();

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setRecorderError(
        'متصفح جهازك لا يدعم تسجيل الصوت مباشرة. جرّب فتح الصفحة عبر Chrome أو Safari.'
      );
      return;
    }

    const token = ++recordingSessionTokenRef.current;
    recorderAbortedRef.current = false;
    let stream: MediaStream | null = null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isMountedRef.current || recordingSessionTokenRef.current !== token) {
        stopAndReleaseStream(stream);
        return;
      }

      mediaStreamRef.current = stream;
      chunksRef.current = [];
      const chosenMime = pickSupportedRecordingMimeType();
      const mr = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      mr.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      mr.onstop = () => {
        clearRecordingTimer();
        stopAndReleaseStream(stream);
        mediaRecorderRef.current = null;

        if (
          recorderAbortedRef.current ||
          !isMountedRef.current ||
          recordingSessionTokenRef.current !== token
        ) {
          chunksRef.current = [];
          return;
        }

        const rawDurationSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartedAtRef.current) / 1000)
        );
        const mimeType = mr.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        chunksRef.current = [];

        const validation = validateLocalRecordingBeforeUpload({
          blob,
          durationSec: rawDurationSec,
          mimeType,
        });
        if (!validation.valid) {
          setRecorderError(validation.message);
          return;
        }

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
        const sec = Math.floor((Date.now() - recordingStartedAtRef.current) / 1000);
        setElapsedSec(sec);
        if (sec >= CLIENT_MAX_RECORDING_DURATION_SECONDS) {
          setRecorderError(
            'تم إيقاف التسجيل تلقائيًا عند الوصول إلى الحد الأقصى (٣ دقائق).'
          );
          handleStopRecording();
        }
      }, 250) as unknown as number;

      setIsRecording(true);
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
    if (!canRecordOrSubmit || submitBusy || !onSubmitManualTask) return;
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
      } else if (!hasUploadedRecording) {
        throw new Error('يرجى تسجيل قراءة الدرس أولًا قبل الإرسال للمعلمة.');
      }

      const submitRes = await onSubmitManualTask(
        'noor',
        { confirmedComplete: true, mode: 'young_learners_letters_v1' },
        day
      );
      if (!isMountedRef.current) return;

      audioService.playSuccess();
      audioService.playCatalogClip('submit_homework');
      setSubmitSuccessMsg(
        submitRes.feedback ||
          'تم إرسال تسجيل نور البيان للمعلمة بنجاح، وبانتظار المراجعة.'
      );
    } catch (err) {
      if (!isMountedRef.current) return;
      if (pendingRecording) {
        setPendingRecording(recordingService.getPendingRecording(student.id, day, 'noor'));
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

  const handleToggleCloudPlayback = async () => {
    const key = `self_${day}_noor`;
    if (playbackState.status === 'playing' && playbackState.key === key) {
      recordingService.stopPlayback();
      return;
    }
    audioService.stopAll();
    try {
      await recordingService.playCloudRecording({
        day,
        subjectId: 'noor',
      });
    } catch {
      // handled via playbackState
    }
  };

  if (!lessonConfig) {
    return null;
  }

  if (!isDayAllowed) {
    return (
      <div
        dir="rtl"
        className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-sm flex items-center justify-center p-4"
      >
        <div className="max-w-lg w-full bg-white rounded-3xl p-6 shadow-2xl">
          <AcademyDayGateNotice
            mode={gateMode}
            day={day}
            subjectLabelAr={`نور البيان — ${lessonConfig.titleAr}`}
            errorMessage={academySettingsError}
            onRetry={onRetryAcademySettings}
            onClose={onClose}
          />
        </div>
      </div>
    );
  }

  const daySelectorStrip = onSelectDay && maxConfiguredDay > 0 ? (
    <div
      role="navigation"
      aria-label="أيام منهج نور البيان"
      data-testid="young-noor-day-selector"
      className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
    >
      {Array.from({ length: maxConfiguredDay }, (_, idx) => idx + 1).map((d) => {
        const isSelected = d === day;
        const isOpen = isAcademyDayAccessAllowed(d, gateProps);
        const shortLabel = getYoungLearnersNoorShortLabel(student.classroomId, d);
        const dStatus = student.days[d]?.noor?.status;
        const done = dStatus === 'teacher_approved';

        return (
          <button
            key={d}
            type="button"
            disabled={!isOpen || isRecording || submitBusy}
            aria-disabled={!isOpen}
            data-noor-day-tab={d}
            onClick={() => {
              if (!isOpen || isRecording || submitBusy || d === day) return;
              audioService.playClick();
              void onSelectDay(d);
            }}
            className={`min-h-[38px] px-3 py-1.5 rounded-2xl border text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors tabular-nums inline-flex items-center gap-1.5 ${
              !isOpen
                ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                : isSelected
                ? 'bg-slate-900 border-slate-900 text-white cursor-pointer'
                : done
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100 cursor-pointer'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer'
            }`}
          >
            {!isOpen && <Lock className="w-3.5 h-3.5 shrink-0" />}
            <span>
              اليوم {toArabicDigits(d)}
              {shortLabel ? `: ${shortLabel}` : ''}
              {done ? ' ✓' : ''}
            </span>
          </button>
        );
      })}
    </div>
  ) : undefined;

  const isCloudSelfPlaying =
    playbackState.status === 'playing' && playbackState.key === `self_${day}_noor`;
  const isCloudSelfLoading =
    playbackState.status === 'loading' && playbackState.key === `self_${day}_noor`;

  return (
    <SlideLessonContainer
      titleAr={lessonConfig.titleAr}
      subtitleAr={currentSlide?.subtitle ?? lessonConfig.subtitleAr}
      currentSlideIndex={safeSlideIndex}
      totalSlides={slides.length}
      onPrev={() => setCurrentSlideIndex((prev) => Math.max(0, prev - 1))}
      onNext={() => {
        const nextIdx = Math.min(slides.length - 1, safeSlideIndex + 1);
        if (nextIdx === safeSlideIndex) {
          onClose();
          return;
        }
        if (canEnterSlideIndex(nextIdx)) {
          setCurrentSlideIndex(nextIdx);
        }
      }}
      canPrev={safeSlideIndex > 0}
      canNext={
        safeSlideIndex === slides.length - 1 || canEnterSlideIndex(safeSlideIndex + 1)
      }
      isLastSlide={safeSlideIndex === slides.length - 1}
      primaryColor={theme.primaryColor}
      accentColor={theme.accentColor}
      classroomNameAr={
        isOceanClassroom ? 'فصل المحيط KG2' : 'فصل العسل KG1'
      }
      resetScrollKey={`${student.classroomId}_${day}`}
      headerSlot={daySelectorStrip}
      onClose={onClose}
    >
      <div
        dir="rtl"
        data-testid="young-learners-noor-lesson-view"
        data-noor-classroom={lessonConfig.classroomId}
        data-noor-day={day}
        className="w-full flex flex-col items-center"
      >
        {/* Teacher review note banner when present */}
        {(activeTask.teacherNote || activeTask.status === 'teacher_approved') && (
          <div
            className={`w-full max-w-3xl mb-5 p-4 rounded-3xl border-2 space-y-1.5 ${
              activeTask.status === 'teacher_approved'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : 'bg-sky-50 border-sky-300 text-sky-950'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-sm">
              <span className="inline-flex items-center gap-2">
                {activeTask.status === 'teacher_approved' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <MessageSquareText className="w-5 h-5 text-sky-700 shrink-0" />
                )}
                <span>تقييم المعلمة: {getStatusLabel(activeTask.status)}</span>
              </span>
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

        {/* VIDEO SLIDE(S): Honey = 1 slide, Ocean = 2 sequential slides */}
        {currentSlide?.kind === 'video' && (() => {
          const { letterAsset, stepIndex } = currentSlide;
          const nextSlideIdx = safeSlideIndex + 1;
          const nextLetter = lessonConfig.letters[stepIndex + 1];
          const isConfirmed = Boolean(confirmedVideoIds[letterAsset.id]);
          const confirmLabel = nextLetter
            ? `شاهدت فيديو ${letterAsset.nameAr} كاملًا — الانتقال إلى فيديو ${nextLetter.nameAr}`
            : `شاهدت فيديو ${letterAsset.nameAr} كاملًا — الانتقال إلى الصورة والتسجيل`;

          return (
            <div
              className="w-full max-w-2xl mx-auto space-y-5 flex flex-col items-center"
              data-noor-slide={currentSlide.id}
              data-noor-video-letter={letterAsset.id}
            >
              <div className="flex items-center gap-3 w-full">
                <div
                  className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shadow-md shrink-0"
                  style={{ backgroundColor: theme.buttonBgColor }}
                >
                  <Video className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
                    {letterAsset.videoTitleAr}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    {lessonConfig.subtitleAr} · {letterAsset.labelAr}
                  </p>
                </div>
              </div>

              <div className="w-full space-y-4">
                <div
                  className={`relative w-full aspect-video rounded-2xl overflow-hidden shadow-lg border-2 ${theme.cardBorderClass} bg-slate-950`}
                >
                  <iframe
                    key={letterAsset.googleDriveFileId}
                    src={letterAsset.googleDrivePreviewUrl}
                    title={letterAsset.videoTitleAr}
                    className="w-full h-full border-0"
                    allow="autoplay; fullscreen; picture-in-picture"
                    allowFullScreen
                  />
                </div>

                <div
                  className={`p-4 rounded-2xl border ${theme.cardBorderClass} ${theme.cardSurfaceClass} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
                >
                  <p className="text-xs sm:text-sm font-medium text-slate-700 leading-relaxed">
                    {letterAsset.videoDescriptionAr}
                  </p>
                  <a
                    href={letterAsset.googleDriveVideoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-noor-external-video={letterAsset.id}
                    className="min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white shadow-sm inline-flex items-center justify-center gap-2 transition-opacity hover:opacity-90 shrink-0 cursor-pointer"
                    style={{ backgroundColor: theme.buttonBgColor }}
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" />
                    <span>فتح الفيديو في نافذة مستقلة</span>
                  </a>
                </div>

                <div className="p-4 sm:p-5 rounded-3xl bg-white border-2 border-emerald-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h4 className="text-sm sm:text-base font-extrabold text-slate-900">
                      {nextLetter
                        ? `بعد مشاهدة فيديو ${letterAsset.nameAr} كاملًا:`
                        : 'بعد الانتهاء من مشاهدة الفيديو كاملًا:'}
                    </h4>
                    <p className="text-xs text-slate-600">
                      {nextLetter
                        ? `اضغط على الزر لتأكيد إكمال المشاهدة والانتقال إلى فيديو حرف ${nextLetter.nameAr}.`
                        : isOceanClassroom
                        ? 'اضغط على الزر لفتح لوحتي الحرفين معًا وبدء تسجيل صوتك وإرساله للمعلمة.'
                        : 'اضغط على الزر لفتح صورة اللوحة التعليمية وبدء تسجيل صوتك وإرساله للمعلمة.'}
                    </p>
                    {isConfirmed && (
                      <p className="text-xs font-bold text-emerald-700">
                        تم تأكيد مشاهدة هذا الفيديو بنجاح
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    data-noor-confirm-video={letterAsset.id}
                    onClick={() =>
                      handleConfirmVideoAndContinue(letterAsset.id, nextSlideIdx)
                    }
                    className="min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-md cursor-pointer shrink-0 active:scale-[0.98]"
                  >
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>{confirmLabel}</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* RECORDING SLIDE: Image(s) stay clearly visible throughout recording */}
        {currentSlide?.kind === 'recording' && (
          <div
            className="w-full max-w-3xl mx-auto space-y-5"
            data-noor-slide="recording"
          >
            {!canEnterRecordingStage ? (
              <div
                data-noor-video-gate-locked="true"
                className="p-6 rounded-3xl bg-amber-50 border-2 border-amber-300 text-center space-y-4"
              >
                <Lock className="w-10 h-10 text-amber-700 mx-auto" />
                <div className="space-y-1">
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                    يجب تأكيد مشاهدة الفيديو كاملًا أولًا قبل بدء التسجيل
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700">
                    ارجع إلى شريحة الفيديو واضغط على زر تأكيد إكمال المشاهدة للانتقال إلى اللوحة والتسجيل.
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
                {/* Prominent educational board image(s) kept visible throughout recording */}
                <div
                  data-noor-image-card="true"
                  className={`p-3.5 sm:p-5 rounded-3xl border-2 ${theme.cardBorderClass} bg-white shadow-md space-y-3.5`}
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
                        ? 'تظهر اللوحتان بوضوح أمامك طوال التسجيل'
                        : 'تظهر اللوحة بوضوح أمامك طوال التسجيل'}
                    </span>
                  </div>

                  <div
                    className={
                      isOceanClassroom
                        ? 'grid grid-cols-1 md:grid-cols-2 gap-4'
                        : 'w-full'
                    }
                  >
                    {lessonConfig.letters.map((letterAsset, idx) => {
                      const hasLoadError = Boolean(imageLoadErrors[letterAsset.id]);
                      return (
                        <div
                          key={letterAsset.id}
                          data-noor-board={letterAsset.id}
                          className="space-y-1.5"
                        >
                          {isOceanClassroom && (
                            <div className="flex items-center justify-between px-1 text-xs sm:text-sm font-extrabold text-slate-800">
                              <span>
                                {toArabicDigits(idx + 1)}. {letterAsset.boardTitleAr}
                              </span>
                              <span className="text-slate-500">
                                ({letterAsset.letterGlyph})
                              </span>
                            </div>
                          )}

                          {!hasLoadError ? (
                            <div className="w-full rounded-2xl overflow-hidden bg-sky-50 border border-slate-200 flex items-center justify-center">
                              <img
                                src={letterAsset.imageUrl}
                                alt={letterAsset.imageAlt}
                                referrerPolicy="no-referrer"
                                data-noor-image="true"
                                data-noor-image-letter={letterAsset.id}
                                onError={() =>
                                  setImageLoadErrors((prev) => ({
                                    ...prev,
                                    [letterAsset.id]: true,
                                  }))
                                }
                                className={
                                  isOceanClassroom
                                    ? 'w-full h-auto max-h-[380px] object-contain mx-auto block'
                                    : 'w-full h-auto max-h-[460px] object-contain mx-auto block'
                                }
                              />
                            </div>
                          ) : (
                            <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200 text-center space-y-2">
                              <div className="text-5xl font-black text-amber-900">
                                {letterAsset.letterGlyph}
                              </div>
                              <p className="text-xs font-bold text-amber-800">
                                تعذر عرض صورة اللوحة حاليًا — تأكد من وجود الملف في{' '}
                                {letterAsset.imageUrl}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Voice Recorder directly beneath the image(s) */}
                <div
                  data-noor-recorder="true"
                  className={`p-4 sm:p-6 rounded-3xl border-2 ${theme.cardBorderClass} ${theme.cardSurfaceClass} space-y-4 shadow-xs`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-base sm:text-lg font-extrabold text-slate-900 font-display flex items-center gap-2">
                        <Mic className="w-5 h-5 text-rose-600 shrink-0" />
                        <span>
                          تسجيل صوت الطالب — اليوم {toArabicDigits(day)}
                        </span>
                      </h4>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {lessonConfig.recordingInstructionAr}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-xl text-xs font-extrabold ${
                        activeTask.status === 'teacher_approved'
                          ? 'bg-emerald-100 text-emerald-900'
                          : activeTask.status === 'pending_review'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {getStatusLabel(activeTask.status)}
                    </span>
                  </div>

                  {canRecordOrSubmit ? (
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center gap-3">
                        {!isRecording ? (
                          <button
                            type="button"
                            data-noor-record-start="true"
                            disabled={submitBusy || isSupervisorPreview}
                            onClick={() => void handleStartRecording()}
                            className="min-h-[48px] px-5 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm sm:text-base font-extrabold flex items-center gap-2 shadow-sm cursor-pointer active:scale-[0.98]"
                          >
                            <Mic className="w-5 h-5 shrink-0" />
                            <span>
                              {pendingRecording
                                ? 'إعادة التسجيل من جديد'
                                : 'بدء التسجيل'}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-noor-record-stop="true"
                            onClick={handleStopRecording}
                            className="min-h-[48px] px-5 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm sm:text-base font-extrabold flex items-center gap-2 shadow-sm cursor-pointer tabular-nums"
                          >
                            <Square className="w-5 h-5 shrink-0 text-rose-400 fill-rose-400" />
                            <span>
                              إيقاف التسجيل ({formatRecordingDuration(elapsedSec)} / ٠٣:٠٠)
                            </span>
                          </button>
                        )}
                      </div>

                      {pendingRecording && (
                        <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-700">
                            <span>
                              مدة التسجيل: {formatRecordingDuration(pendingRecording.durationSec)} ·{' '}
                              {formatRecordingSizeMb(pendingRecording.blob.size)}
                            </span>
                            <button
                              type="button"
                              disabled={submitBusy}
                              onClick={handleDeletePendingRecording}
                              className="text-rose-700 hover:text-rose-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                              <span>حذف وإعادة</span>
                            </button>
                          </div>

                          <audio
                            controls
                            preload="metadata"
                            src={pendingRecording.previewUrl}
                            onPlay={() => setIsLocalPreviewPlaying(true)}
                            onPause={() => setIsLocalPreviewPlaying(false)}
                            onEnded={() => setIsLocalPreviewPlaying(false)}
                            className="w-full h-10"
                          />
                        </div>
                      )}

                      {(pendingRecording || hasUploadedRecording) && (
                        <button
                          type="button"
                          data-noor-submit="true"
                          disabled={submitBusy || isRecording || isSupervisorPreview}
                          onClick={() => void handleSubmitRecordingToTeacher()}
                          className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 shadow-md cursor-pointer active:scale-[0.98]"
                        >
                          {submitBusy ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                              <span>جارٍ رفع التسجيل وإرساله للمعلمة...</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-5 h-5 shrink-0" />
                              <span>إرسال التسجيل للمعلمة</span>
                            </>
                          )}
                        </button>
                      )}

                      {isLocalPreviewPlaying && (
                        <p className="text-xs font-bold text-sky-700">
                          جارٍ تشغيل التسجيل للمعاينة قبل الإرسال...
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm font-extrabold text-slate-800">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span>
                          {activeTask.status === 'teacher_approved'
                            ? 'تم اعتماد قراءتك من المعلمة بنجاح.'
                            : 'تم إرسال تسجيلك للمعلمة وهو بانتظار المراجعة.'}
                        </span>
                      </div>
                      {hasUploadedRecording && (
                        <button
                          type="button"
                          onClick={() => void handleToggleCloudPlayback()}
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                        >
                          {isCloudSelfLoading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : isCloudSelfPlaying ? (
                            <RefreshCw className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                          <span>
                            {isCloudSelfPlaying ? 'إيقاف التشغيل' : 'الاستماع لتسجيلي'}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  {recorderError && (
                    <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{recorderError}</span>
                    </div>
                  )}

                  {submitSuccessMsg && (
                    <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold flex items-center gap-2">
                      <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                      <span>{submitSuccessMsg}</span>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </SlideLessonContainer>
  );
};
