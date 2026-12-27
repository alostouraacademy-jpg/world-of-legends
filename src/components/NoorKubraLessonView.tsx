import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  Headphones,
  Loader2,
  Lock,
  MessageSquareText,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Star,
  Volume2,
} from 'lucide-react';
import {
  formatArabicNoteDateTime,
  getStatusLabel,
  getTeacherNoteAuthorLabel,
  toArabicDigits,
} from '../data/academyData';
import {
  NOOR_KUBRA_DAYS,
  NOOR_KUBRA_SINGLE_AUDIO,
  type NoorKubraDayLesson,
  type NoorKubraSingleAudioConfig,
  getNoorKubraDayLesson,
  getNoorKubraWordCount,
  isNoorKubraClassroom,
  resolveNoorKubraDayAudioSegment,
} from '../data/noorKubraCurriculum';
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
import {
  getNoorReviewStamp,
  markNoorReviewSeen,
} from '../services/studentFirestoreService';
import type { StudentRecord, TaskProgress } from '../types/academy';
import {
  AcademyDayGateNotice,
  type AcademyDayGateProps,
  getAcademyDayAccessMode,
  isAcademyDayAccessAllowed,
} from './AcademyDayGate';
import { SlideLessonContainer } from './SlideLessonContainer';
import { getSpellingClassroomTheme } from './SpellingLessonView';

type NoorSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'noor' }
>['submission'];

export interface NoorKubraLessonViewProps extends AcademyDayGateProps {
  student: StudentRecord;
  initialDay?: number;
  audioConfig?: NoorKubraSingleAudioConfig;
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

interface NoorKubraWordsBoardProps {
  lesson: NoorKubraDayLesson;
  cardBorderClass: string;
  cardSurfaceClass: string;
  badgeClass: string;
  stageTag: 'listen' | 'record';
}

/**
 * Shared verbatim word board used identically on BOTH the Listening and Recording stages
 * so the child always sees the exact same words, order, grouping, and diacritics.
 */
export const NoorKubraWordsBoard: React.FC<NoorKubraWordsBoardProps> = ({
  lesson,
  cardBorderClass,
  cardSurfaceClass,
  badgeClass,
  stageTag,
}) => {
  return (
    <div
      data-noor-kubra-words-board={stageTag}
      data-noor-kubra-day={lesson.day}
      dir="rtl"
      className="w-full space-y-5"
    >
      {lesson.groups.map((group) => (
        <section
          key={group.id}
          data-noor-kubra-group={group.id}
          className={`rounded-3xl border-2 ${cardBorderClass} ${cardSurfaceClass} p-4 sm:p-5 space-y-4 shadow-xs`}
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm sm:text-base font-extrabold text-slate-900 font-display flex items-center gap-2">
              <BookOpen className="w-4 h-4 shrink-0 text-slate-700" />
              <span>{group.labelAr}</span>
            </h4>
            <span
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${badgeClass}`}
            >
              {toArabicDigits(
                group.wordRows.reduce((sum, r) => sum + r.length, 0) +
                  (group.phrases?.length ?? 0)
              )}{' '}
              عنصرًا
            </span>
          </div>

          {group.wordRows.length > 0 && (
            <div className="space-y-3">
              {group.wordRows.map((row, rowIdx) => {
                const colsClass =
                  row.length >= 5
                    ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5'
                    : 'grid-cols-2 sm:grid-cols-4';
                return (
                  <div
                    key={`${group.id}_row_${rowIdx}`}
                    className={`grid ${colsClass} gap-2.5 sm:gap-3`}
                  >
                    {row.map((word, wordIdx) => (
                      <div
                        key={`${group.id}_r${rowIdx}_w${wordIdx}`}
                        data-noor-kubra-word="true"
                        className={`rounded-2xl border-2 ${cardBorderClass} bg-white px-2.5 py-4 sm:py-5 text-center shadow-2xs flex items-center justify-center min-h-[72px] sm:min-h-[82px]`}
                      >
                        <span
                          className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display tracking-normal"
                          style={{ lineHeight: 1.9 }}
                        >
                          {word}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          {group.phrases && group.phrases.length > 0 && (
            <div
              className={`${
                group.wordRows.length > 0 ? 'pt-3 border-t border-slate-200/80 ' : ''
              }space-y-2.5`}
            >
              <div className="text-xs font-extrabold text-slate-700">
                تراكيب وقراءة متصلة
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                {group.phrases.map((phrase, phraseIdx) => (
                  <div
                    key={`${group.id}_p${phraseIdx}`}
                    data-noor-kubra-phrase="true"
                    className={`rounded-2xl border-2 ${cardBorderClass} bg-white px-4 py-3.5 sm:py-4 text-center shadow-2xs flex items-center justify-center min-h-[68px]`}
                  >
                    <span
                      className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display"
                      style={{ lineHeight: 1.95 }}
                    >
                      {phrase}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      ))}
    </div>
  );
};

export const NoorKubraLessonView: React.FC<NoorKubraLessonViewProps> = ({
  student,
  initialDay,
  audioConfig = NOOR_KUBRA_SINGLE_AUDIO,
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
  const isAllowedClassroom = isNoorKubraClassroom(student.classroomId);
  const theme = getSpellingClassroomTheme(student.classroomId);

  const safeInitialDay = (() => {
    const candidate = initialDay ?? student.currentDay;
    return getNoorKubraDayLesson(candidate) ? candidate : 1;
  })();

  const [selectedDay, setSelectedDay] = useState<number>(safeInitialDay);
  const [stageIndex, setStageIndex] = useState<0 | 1>(0); // 0 = Listen, 1 = Record
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [hasFinishedListening, setHasFinishedListening] = useState(false);
  const [audioPlayError, setAudioPlayError] = useState('');

  // Recording state
  const [pendingRecording, setPendingRecording] =
    useState<PendingLocalRecording | null>(() =>
      recordingService.getPendingRecording(student.id, safeInitialDay, 'noor')
    );
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recorderError, setRecorderError] = useState('');
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitSuccessMsg, setSubmitSuccessMsg] = useState('');
  const [playbackState, setPlaybackState] = useState<CloudPlaybackState>(() =>
    recordingService.getPlaybackState()
  );
  const [isLocalPreviewPlaying, setIsLocalPreviewPlaying] = useState(false);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const isMountedRef = useRef(true);
  const recordingSessionTokenRef = useRef(0);
  const recorderAbortedRef = useRef(false);
  const recordingStartedAtRef = useRef(0);
  const timerIntervalRef = useRef<number | null>(null);

  const lesson = useMemo(
    () => getNoorKubraDayLesson(selectedDay) ?? NOOR_KUBRA_DAYS[0],
    [selectedDay]
  );
  const counts = useMemo(() => getNoorKubraWordCount(lesson), [lesson]);
  const audioSegment = useMemo(
    () =>
      resolveNoorKubraDayAudioSegment(
        lesson.day,
        audioConfig,
        student.classroomId
      ),
    [lesson.day, audioConfig, student.classroomId]
  );
  const gateMode = getAcademyDayAccessMode(gateProps);
  const isDayAllowed = isAcademyDayAccessAllowed(lesson.day, gateProps);
  const activeTask: TaskProgress = useMemo(
    () => student.days[lesson.day]?.noor ?? { status: 'not_started' },
    [student.days, lesson.day]
  );
  const isApproved = activeTask.status === 'teacher_approved';
  const canRecord =
    isAllowedClassroom && isDayAllowed && !isApproved && !isSupervisorPreview;

  const isCloudPlaybackBusy =
    playbackState.status === 'playing' || playbackState.status === 'loading';
  const selfPlaybackKey = `self_${lesson.day}_noor`;
  const isThisCloudPlaying =
    playbackState.status === 'playing' && playbackState.key === selfPlaybackKey;
  const isThisCloudLoading =
    playbackState.status === 'loading' && playbackState.key === selfPlaybackKey;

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
          // Ignore track stop errors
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
          // Ignore teardown error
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

  const stopDayAudioSegment = () => {
    const el = audioElRef.current;
    if (el) {
      try {
        el.pause();
        if (audioSegment.ready && el.readyState >= 1) {
          el.currentTime = audioSegment.startSec;
        }
      } catch {
        // Ignore seek errors on unloaded media
      }
    }
    setIsAudioPlaying(false);
  };

  useEffect(() => {
    isMountedRef.current = true;
    const unsubscribe = recordingService.subscribePlaybackState((next) => {
      if (isMountedRef.current) setPlaybackState(next);
    });
    return () => {
      isMountedRef.current = false;
      unsubscribe();
      cleanupRecorderResources(true);
      recordingService.stopPlayback();
      const el = audioElRef.current;
      if (el) {
        try {
          el.pause();
        } catch {
          // Ignore
        }
      }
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
      isCloudPlaybackBusy || isLocalPreviewPlaying
    );
  }, [isCloudPlaybackBusy, isLocalPreviewPlaying]);

  // High-resolution segment end guard (only needed for sliced segments from the combined file)
  useEffect(() => {
    if (!isAudioPlaying || !audioSegment.ready || audioSegment.endSec === null) return;
    const endSec = audioSegment.endSec;
    const startSec = audioSegment.startSec;
    const id = setInterval(() => {
      const el = audioElRef.current;
      if (!el || el.readyState < 1) return;
      if (el.currentTime < startSec - 0.05) {
        el.currentTime = startSec;
      } else if (el.currentTime >= endSec) {
        el.pause();
        el.currentTime = startSec;
        if (isMountedRef.current) {
          setIsAudioPlaying(false);
          setHasFinishedListening(true);
        }
      }
    }, 80);
    return () => clearInterval(id);
  }, [isAudioPlaying, audioSegment]);

  // Reset stage/media when changing day or student
  useEffect(() => {
    cleanupRecorderResources(true);
    recordingService.stopPlayback();
    stopDayAudioSegment();
    setIsRecording(false);
    setIsLocalPreviewPlaying(false);
    setElapsedSec(0);
    setRecorderError('');
    setAudioPlayError('');
    setSubmitSuccessMsg('');
    setHasFinishedListening(false);
    setStageIndex(0);
    setPendingRecording(
      recordingService.getPendingRecording(student.id, lesson.day, 'noor')
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id, student.classroomId, lesson.day]);

  // Mark unseen Noor notification as seen when viewing a reviewed day
  useEffect(() => {
    if (!isAllowedClassroom || isSupervisorPreview) return;
    const stamp = getNoorReviewStamp(activeTask);
    if (stamp) {
      markNoorReviewSeen(student.id, lesson.day, stamp);
      onMarkNotificationSeen?.(lesson.day, stamp);
    }
  }, [
    isAllowedClassroom,
    isSupervisorPreview,
    student.id,
    lesson.day,
    activeTask,
    onMarkNotificationSeen,
  ]);

  const handleSelectDay = (day: number) => {
    if (!getNoorKubraDayLesson(day) || day === selectedDay) return;
    stopDayAudioSegment();
    audioService.playClick();
    setSelectedDay(day);
    if (onSelectDay) {
      void onSelectDay(day);
    }
  };

  // Audio file playback controls (standalone full files play directly in user gesture for Safari iOS; NO TTS fallback)
  const playSegmentFromStart = async (restart: boolean) => {
    if (!audioSegment.ready) return;
    const el = audioElRef.current;
    if (!el) return;
    setAudioPlayError('');
    recordingService.stopPlayback();
    audioService.stopAll();

    try {
      if (el.error) {
        el.load();
      }
      if (audioSegment.endSec === null) {
        if (el.readyState >= 1 && (restart || el.ended)) {
          el.currentTime = 0;
        }
      } else if (
        el.readyState >= 1 &&
        (restart ||
          el.currentTime < audioSegment.startSec ||
          el.currentTime >= audioSegment.endSec - 0.05)
      ) {
        el.currentTime = audioSegment.startSec;
      }
      await el.play();
      if (isMountedRef.current) setIsAudioPlaying(true);
    } catch {
      if (isMountedRef.current) {
        setIsAudioPlaying(false);
        setAudioPlayError(
          'تعذّر تشغيل مقطع الصوت حاليًا. تأكدي من توفّر الملف الصوتي النهائي ثم أعيدي المحاولة.'
        );
      }
    }
  };

  const handleToggleDayAudio = () => {
    if (!audioSegment.ready) return;
    if (isAudioPlaying) {
      const el = audioElRef.current;
      if (el) el.pause();
      setIsAudioPlaying(false);
      return;
    }
    void playSegmentFromStart(false);
  };

  const handleReplayDayAudio = () => {
    if (!audioSegment.ready) return;
    setHasFinishedListening(false);
    void playSegmentFromStart(true);
  };

  const handleSegmentTimeUpdate = () => {
    if (!audioSegment.ready || audioSegment.endSec === null) return;
    const el = audioElRef.current;
    if (!el) return;
    if (el.currentTime >= audioSegment.endSec) {
      el.pause();
      el.currentTime = audioSegment.startSec;
      setIsAudioPlaying(false);
      setHasFinishedListening(true);
    }
  };

  const handleSegmentSeeking = () => {
    if (!audioSegment.ready || audioSegment.endSec === null) return;
    const el = audioElRef.current;
    if (!el) return;
    if (el.currentTime < audioSegment.startSec) {
      el.currentTime = audioSegment.startSec;
    } else if (el.currentTime > audioSegment.endSec) {
      el.currentTime = audioSegment.endSec;
    }
  };

  const handleSegmentLoadedMetadata = () => {
    if (!audioSegment.ready || audioSegment.endSec === null) return;
    const el = audioElRef.current;
    if (!el) return;
    try {
      el.currentTime = audioSegment.startSec;
    } catch {
      // Ignore
    }
  };

  const handleEnterRecordingStage = () => {
    stopDayAudioSegment();
    audioService.playClick();
    setStageIndex(1);
  };

  const handleBackToListeningStage = () => {
    if (isRecording || submitBusy) return;
    audioService.playClick();
    setStageIndex(0);
  };

  // Student voice recording handlers (existing recordingService pipeline)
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
    if (isMountedRef.current) setIsRecording(false);
  };

  const handleStartRecording = async () => {
    if (!isMountedRef.current || !canRecord || submitBusy) return;
    stopDayAudioSegment();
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
        'المتصفح الحالي لا يدعم التسجيل الصوتي بالميكروفون. يرجى استخدام متصفح حديث على الجوال أو الآيباد.'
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
        if (mediaRecorderRef.current === mr) mediaRecorderRef.current = null;
        const recordedChunks = chunksRef.current;
        chunksRef.current = [];

        if (!isMountedRef.current || recorderAbortedRef.current) return;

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

        // Hold recording strictly in memory until child listens & taps "إرسال إلى المعلمة"
        const savedPending = recordingService.savePendingRecording({
          studentId: student.id,
          day: lesson.day,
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

      if (isMountedRef.current) setIsRecording(true);
    } catch {
      clearRecordingTimer();
      stopAndReleaseStream(stream);
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      if (isMountedRef.current) {
        setIsRecording(false);
        setRecorderError(
          'تعذّر الوصول للميكروفون. تأكدي من السماح للمتصفح باستخدام الميكروفون ثم أعيدي المحاولة.'
        );
      }
    }
  };

  const handleDiscardPendingAndReRecord = () => {
    if (submitBusy) return;
    setIsLocalPreviewPlaying(false);
    recordingService.clearPendingRecording(student.id, lesson.day, 'noor');
    setPendingRecording(null);
    setRecorderError('');
    setSubmitSuccessMsg('');
  };

  const hasCloudRecording = Boolean(activeTask.recording?.hasRecording);
  const hasReadyLocalRecording = Boolean(
    pendingRecording && pendingRecording.sizeBytes > 0
  );
  const canSendToTeacher =
    canRecord &&
    !isRecording &&
    !submitBusy &&
    (hasReadyLocalRecording || hasCloudRecording);

  const handleSubmitToTeacher = async () => {
    if (!canRecord || isRecording || submitBusy) return;
    if (!hasReadyLocalRecording && !hasCloudRecording) {
      setRecorderError(
        'لا يمكن إرسال تسجيل فارغ. ابدئي التسجيل واقرئي كلمات اليوم أولًا.'
      );
      return;
    }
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
      }

      const submitRes = await onSubmitManualTask(
        'noor',
        { confirmedComplete: true, mode: 'kubra_v1' },
        lesson.day
      );
      if (!isMountedRef.current) return;

      audioService.playSuccess();
      audioService.playCatalogClip('submit_homework');
      setSubmitSuccessMsg(
        submitRes.feedback ||
          `تم إرسال تسجيل ${lesson.titleAr} إلى المعلمة للمراجعة بنجاح.`
      );
    } catch (err) {
      if (!isMountedRef.current) return;
      if (pendingRecording) {
        setPendingRecording(
          recordingService.getPendingRecording(student.id, lesson.day, 'noor')
        );
      }
      setRecorderError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذّر إرسال التسجيل إلى المعلمة، يمكنك المحاولة مرة أخرى.'
      );
    } finally {
      if (isMountedRef.current) setSubmitBusy(false);
    }
  };

  const handleToggleCloudPlayback = async () => {
    if (isThisCloudPlaying) {
      recordingService.stopPlayback();
      return;
    }
    stopDayAudioSegment();
    audioService.stopAll();
    try {
      await recordingService.playCloudRecording({
        day: lesson.day,
        subjectId: 'noor',
      });
    } catch {
      // Handled via playbackState listener
    }
  };

  const showStartRecordingCta =
    !audioSegment.ready || hasFinishedListening || hasCloudRecording || hasReadyLocalRecording;

  return (
    <SlideLessonContainer
      titleAr={lesson.titleAr}
      subtitleAr={
        stageIndex === 0
          ? 'اقرئي كلمات اليوم واستمعي إليها بالترتيب ثم ابدئي التسجيل'
          : 'سجّلي قراءتك لجميع كلمات اليوم ثم استمعي للتسجيل وأرسليه إلى المعلمة'
      }
      currentSlideIndex={stageIndex}
      totalSlides={2}
      onPrev={handleBackToListeningStage}
      onNext={() => {
        if (stageIndex === 0) {
          handleEnterRecordingStage();
        } else {
          onClose();
        }
      }}
      canPrev={isAllowedClassroom && isDayAllowed && stageIndex === 1 && !isRecording && !submitBusy}
      canNext={
        isAllowedClassroom &&
        isDayAllowed &&
        (stageIndex === 0 ? showStartRecordingCta : true)
      }
      isLastSlide={!isAllowedClassroom || !isDayAllowed || stageIndex === 1}
      primaryColor={theme.primaryColor}
      accentColor={theme.accentColor}
      classroomNameAr={theme.nameAr}
      resetScrollKey={`${lesson.day}-${stageIndex}`}
      onClose={onClose}
    >
      {!isAllowedClassroom ? (
        <div className="w-full max-w-lg mx-auto p-8 rounded-3xl border-2 border-amber-300 bg-amber-50 text-center space-y-4">
          <AlertCircle className="w-10 h-10 text-amber-700 mx-auto" />
          <h3 className="text-lg font-extrabold text-slate-900">
            منهج نور البيان كبرى مخصص لصفّي القطار ومملكة المرح فقط
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-bold cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      ) : (
        <div
          className="w-full max-w-4xl mx-auto space-y-5"
          data-noor-kubra-root="true"
          data-noor-kubra-classroom={student.classroomId}
        >
          {/* Implemented Days Selector (Days 1..5 ONLY — controlled by central academySettings) */}
          <div
            data-noor-kubra-day-selector="true"
            className="flex flex-wrap items-center justify-center gap-2"
          >
            {NOOR_KUBRA_DAYS.map((item) => {
              const isSelected = item.day === lesson.day;
              const unlocked = isAcademyDayAccessAllowed(item.day, gateProps);
              return (
                <button
                  key={item.day}
                  type="button"
                  data-noor-kubra-day-btn={item.day}
                  data-unlocked={unlocked ? 'true' : 'false'}
                  onClick={() => handleSelectDay(item.day)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-2xl text-xs sm:text-sm font-extrabold border-2 transition-all cursor-pointer flex items-center gap-1.5 ${
                    isSelected
                      ? 'text-white shadow-sm'
                      : unlocked
                      ? `bg-white text-slate-800 ${theme.cardBorderClass} hover:bg-slate-50`
                      : 'bg-slate-100 text-slate-500 border-slate-200'
                  }`}
                  style={
                    isSelected
                      ? {
                          backgroundColor: theme.buttonBgColor,
                          borderColor: theme.buttonBgColor,
                        }
                      : undefined
                  }
                >
                  {!unlocked && <Lock className="w-3.5 h-3.5 shrink-0" />}
                  <span>{item.shortLabelAr}</span>
                </button>
              );
            })}
          </div>

          {!isDayAllowed ? (
            <div className="w-full py-4">
              <AcademyDayGateNotice
                mode={gateMode}
                day={lesson.day}
                subjectLabelAr={lesson.titleAr}
                errorMessage={academySettingsError}
                onRetry={onRetryAcademySettings}
                onClose={onClose}
              />
            </div>
          ) : (
            <>
              {/* Teacher note / review status banner */}
              {(activeTask.teacherNote || activeTask.status !== 'not_started') && (
                <div
                  className={`p-4 rounded-2xl border-2 text-xs sm:text-sm font-bold space-y-1.5 ${
                    activeTask.status === 'teacher_approved'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : activeTask.status === 'needs_practice' ||
                        activeTask.status === 're_record_requested'
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-sky-50 border-sky-200 text-sky-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MessageSquareText className="w-4 h-4 shrink-0" />
                      <span>الحالة: {getStatusLabel(activeTask.status)}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeTask.teacherNote && (
                        <span className="text-[11px] font-bold opacity-85">
                          {getTeacherNoteAuthorLabel(activeTask, student.classroomId, 'noor')}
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
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-800 bg-white/80 px-2.5 py-1 rounded-lg border border-amber-200">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        +١ تسليم · +١ اعتماد
                      </span>
                    </div>
                  </div>
                  {activeTask.teacherNote && (
                    <p className="text-xs sm:text-sm font-semibold leading-relaxed">
                      ملاحظة المعلمة: {activeTask.teacherNote}
                    </p>
                  )}
                </div>
              )}

              {/* Stage indicator tabs */}
              <div className="grid grid-cols-2 gap-2.5 max-w-md mx-auto">
                <button
                  type="button"
                  onClick={handleBackToListeningStage}
                  disabled={isRecording || submitBusy}
                  className={`min-h-[44px] px-3 py-2 rounded-2xl border-2 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                    stageIndex === 0
                      ? 'text-white'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                  style={
                    stageIndex === 0
                      ? {
                          backgroundColor: theme.buttonBgColor,
                          borderColor: theme.buttonBgColor,
                        }
                      : undefined
                  }
                >
                  <Headphones className="w-4 h-4 shrink-0" />
                  <span>١. استماع وقراءة</span>
                </button>
                <button
                  type="button"
                  onClick={handleEnterRecordingStage}
                  disabled={!showStartRecordingCta}
                  className={`min-h-[44px] px-3 py-2 rounded-2xl border-2 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${
                    stageIndex === 1
                      ? 'text-white'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                  style={
                    stageIndex === 1
                      ? {
                          backgroundColor: theme.buttonBgColor,
                          borderColor: theme.buttonBgColor,
                        }
                      : undefined
                  }
                >
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>٢. تسجيل القراءة</span>
                </button>
              </div>

              {/* STAGE 1: LISTENING & READING */}
              {stageIndex === 0 && (
                <div
                  className="space-y-5"
                  data-noor-kubra-stage="listen"
                >
                  {/* Day Title & Single-File Audio Segment Controls */}
                  <div
                    className={`rounded-3xl border-2 ${theme.cardBorderClass} bg-white p-5 sm:p-6 shadow-sm space-y-4`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
                          {lesson.titleAr}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 font-semibold">
                          {theme.nameAr} ·{' '}
                          {counts.wordsCount > 0 && counts.phrasesCount > 0
                            ? `${toArabicDigits(counts.wordsCount)} كلمة و${toArabicDigits(counts.phrasesCount)} تركيبًا`
                            : counts.phrasesCount > 0
                            ? `${toArabicDigits(counts.phrasesCount)} تراكيب`
                            : `${toArabicDigits(counts.wordsCount)} كلمة`}
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1.5 rounded-xl text-xs font-extrabold self-start sm:self-auto ${theme.badgeClass}`}
                      >
                        مقطع اليوم {toArabicDigits(lesson.day)} فقط
                      </span>
                    </div>

                    {/* Audio element for current day lesson (loaded ONLY when final URL + valid segment exist) */}
                    {audioSegment.ready && (
                      <audio
                        key={`${lesson.day}_${audioSegment.audioUrl}`}
                        ref={audioElRef}
                        src={audioSegment.audioUrl}
                        preload="auto"
                        onLoadedMetadata={handleSegmentLoadedMetadata}
                        onTimeUpdate={handleSegmentTimeUpdate}
                        onSeeking={handleSegmentSeeking}
                        onPlay={() => setIsAudioPlaying(true)}
                        onPause={() => setIsAudioPlaying(false)}
                        onError={() => {
                          setIsAudioPlaying(false);
                          setAudioPlayError(
                            'تعذّر تحميل الملف الصوتي لهذا اليوم. تأكدي من توفّر الملف ثم أعيدي المحاولة.'
                          );
                        }}
                        onEnded={() => {
                          setIsAudioPlaying(false);
                          setHasFinishedListening(true);
                        }}
                      />
                    )}

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        data-noor-kubra-audio-play="true"
                        disabled={!audioSegment.ready}
                        onClick={handleToggleDayAudio}
                        className="min-h-[48px] px-5 py-3 rounded-2xl text-white font-extrabold text-sm sm:text-base flex items-center gap-2 shadow-sm cursor-pointer disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed"
                        style={
                          audioSegment.ready
                            ? { backgroundColor: theme.buttonBgColor }
                            : undefined
                        }
                      >
                        {isAudioPlaying ? (
                          <>
                            <Pause className="w-5 h-5 shrink-0" />
                            <span>إيقاف مؤقت</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-5 h-5 shrink-0" />
                            <span>استمعي لنطق كلمات اليوم</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        data-noor-kubra-audio-replay="true"
                        disabled={!audioSegment.ready}
                        onClick={handleReplayDayAudio}
                        className="min-h-[48px] px-4 py-3 rounded-2xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-extrabold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" />
                        <span>إعادة الاستماع</span>
                      </button>
                    </div>

                    {!audioSegment.ready && (
                      <div
                        role="status"
                        data-noor-kubra-audio-pending="true"
                        className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-bold flex items-start gap-2"
                      >
                        <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                        <span>{audioSegment.messageAr}</span>
                      </div>
                    )}

                    {audioPlayError && (
                      <div
                        role="alert"
                        className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{audioPlayError}</span>
                      </div>
                    )}

                    {audioSegment.ready && hasFinishedListening && (
                      <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>أحسنتِ! انتهيتِ من الاستماع لكلمات اليوم.</span>
                      </div>
                    )}
                  </div>

                  {/* Verbatim Word Cards */}
                  <NoorKubraWordsBoard
                    lesson={lesson}
                    cardBorderClass={theme.cardBorderClass}
                    cardSurfaceClass={theme.cardSurfaceClass}
                    badgeClass={theme.badgeClass}
                    stageTag="listen"
                  />

                  {/* Clear CTA to move to Recording Stage */}
                  {showStartRecordingCta && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        data-noor-kubra-start-recording-stage="true"
                        onClick={handleEnterRecordingStage}
                        className="min-h-[56px] px-8 py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white text-base sm:text-lg font-extrabold flex items-center justify-center gap-2.5 shadow-md cursor-pointer active:scale-[0.98]"
                      >
                        <Mic className="w-5 h-5 shrink-0" />
                        <span>ابدئي التسجيل</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* STAGE 2: STUDENT RECORDING */}
              {stageIndex === 1 && (
                <div
                  className="space-y-5"
                  data-noor-kubra-stage="record"
                >
                  {/* Large Child-Friendly Recording Controls (placed above the word board for immediate top access on mobile) */}
                  <div
                    data-noor-kubra-recorder="true"
                    className={`rounded-3xl border-2 ${theme.cardBorderClass} bg-white p-5 sm:p-6 shadow-sm space-y-4`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display flex items-center gap-2">
                          <Mic className="w-5 h-5 text-rose-600 shrink-0" />
                          <span>تسجيل قراءة {lesson.shortLabelAr}</span>
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                          اقرئي جميع الكلمات بالترتيب نفسه، ثم استمعي للتسجيل وأرسليه إلى المعلمة.
                        </p>
                      </div>
                      <span
                        className={`px-3 py-1 rounded-xl text-xs font-extrabold ${
                          isApproved
                            ? 'bg-emerald-100 text-emerald-900'
                            : isRecording
                            ? 'bg-rose-100 text-rose-900'
                            : hasReadyLocalRecording
                            ? 'bg-amber-100 text-amber-900'
                            : hasCloudRecording
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isApproved
                          ? 'معتمد من المعلمة'
                          : isRecording
                          ? 'جارٍ التسجيل'
                          : hasReadyLocalRecording
                          ? 'جاهز للاستماع والإرسال'
                          : hasCloudRecording
                          ? 'تم الحفظ في السحابة'
                          : 'جاهز للتسجيل'}
                      </span>
                    </div>

                    {isSupervisorPreview && (
                      <div className="p-3 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-bold">
                        أنت في وضع المعاينة الإشرافية (للقراءة فقط). تظهر للطالبة أزرار التسجيل والاستماع وإعادة التسجيل والإرسال للمعلمة.
                      </div>
                    )}

                    {/* Main Record / Stop / Re-record buttons */}
                    {canRecord && (
                      <div className="flex flex-wrap items-center gap-3">
                        {!isRecording ? (
                          <button
                            type="button"
                            data-noor-kubra-record-start="true"
                            disabled={submitBusy}
                            onClick={() => void handleStartRecording()}
                            className="min-h-[54px] px-6 py-3 rounded-2xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm sm:text-base font-extrabold flex items-center gap-2 shadow-sm cursor-pointer"
                          >
                            <Mic className="w-5 h-5 shrink-0" />
                            <span>
                              {pendingRecording || hasCloudRecording
                                ? 'إعادة التسجيل'
                                : 'بدء التسجيل'}
                            </span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-noor-kubra-record-stop="true"
                            onClick={handleStopRecording}
                            className="min-h-[54px] px-6 py-3 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm sm:text-base font-extrabold flex items-center gap-2 shadow-sm cursor-pointer tabular-nums"
                          >
                            <Square className="w-5 h-5 shrink-0 text-rose-400 fill-rose-400" />
                            <span>
                              إيقاف التسجيل ({formatRecordingDuration(elapsedSec)} / ٠٣:٠٠)
                            </span>
                          </button>
                        )}

                        {pendingRecording && !isRecording && (
                          <button
                            type="button"
                            data-noor-kubra-re-record="true"
                            disabled={submitBusy}
                            onClick={handleDiscardPendingAndReRecord}
                            className="min-h-[48px] px-4 py-2.5 rounded-2xl border-2 border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 text-xs sm:text-sm font-extrabold flex items-center gap-1.5 cursor-pointer"
                          >
                            <RotateCcw className="w-4 h-4 shrink-0" />
                            <span>حذف وإعادة التسجيل</span>
                          </button>
                        )}

                        {isRecording && (
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-700">
                            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
                            جارٍ تسجيل صوتك الآن...
                          </span>
                        )}
                      </div>
                    )}

                    {/* Local Preview BEFORE submitting */}
                    {pendingRecording && (
                      <div
                        data-noor-kubra-local-preview="true"
                        className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2"
                      >
                        <div className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
                          <Volume2 className="w-4 h-4 text-slate-600 shrink-0" />
                          <span>
                            الاستماع إلى التسجيل ({toArabicDigits(Math.round(pendingRecording.durationSec))} ث ·{' '}
                            {formatRecordingSizeMb(pendingRecording.sizeBytes)})
                          </span>
                        </div>
                        <audio
                          controls
                          src={pendingRecording.previewUrl}
                          onPlay={() => {
                            audioService.stopAll();
                            setIsLocalPreviewPlaying(true);
                          }}
                          onPause={() => setIsLocalPreviewPlaying(false)}
                          onEnded={() => setIsLocalPreviewPlaying(false)}
                          className="h-11 w-full max-w-md"
                        />
                      </div>
                    )}

                    {/* Saved Cloud Recording Playback */}
                    {hasCloudRecording && activeTask.recording && (
                      <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs sm:text-sm text-emerald-900 font-bold flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          <span>
                            التسجيل المحفوظ ({toArabicDigits(Math.round(activeTask.recording.durationSec))} ث ·{' '}
                            {formatRecordingSizeMb(activeTask.recording.sizeBytes)})
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isThisCloudLoading}
                          onClick={() => void handleToggleCloudPlayback()}
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          {isThisCloudLoading ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin" />
                              جارٍ تجهيز الصوت...
                            </>
                          ) : isThisCloudPlaying ? (
                            <>
                              <Square className="w-4 h-4" />
                              إيقاف التشغيل
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-4 h-4" />
                              الاستماع إلى التسجيل
                            </>
                          )}
                        </button>
                      </div>
                    )}

                    {recorderError && (
                      <div
                        role="alert"
                        className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm font-bold flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{recorderError}</span>
                      </div>
                    )}

                    {submitSuccessMsg && (
                      <div
                        role="status"
                        className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm font-bold flex items-start gap-2"
                      >
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                        <span>{submitSuccessMsg}</span>
                      </div>
                    )}

                    {/* Submit button appears after recording exists (never allows empty submit) */}
                    {canRecord && (hasReadyLocalRecording || hasCloudRecording) && (
                      <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs text-slate-600 font-semibold">
                          تأكدي من سماع تسجيلك بوضوح قبل الضغط على الإرسال.
                        </span>
                        <button
                          type="button"
                          data-noor-kubra-submit="true"
                          disabled={!canSendToTeacher}
                          onClick={() => void handleSubmitToTeacher()}
                          className="min-h-[52px] px-6 py-3 rounded-2xl text-white text-sm sm:text-base font-extrabold flex items-center gap-2 shadow-md cursor-pointer disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed"
                          style={
                            canSendToTeacher
                              ? { backgroundColor: theme.buttonBgColor }
                              : undefined
                          }
                        >
                          {submitBusy ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span>جارٍ الإرسال إلى المعلمة...</span>
                            </>
                          ) : (
                            <>
                              <Send className="w-5 h-5 shrink-0" />
                              <span>إرسال إلى المعلمة</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Identical Word Board during recording */}
                  <NoorKubraWordsBoard
                    lesson={lesson}
                    cardBorderClass={theme.cardBorderClass}
                    cardSurfaceClass={theme.cardSurfaceClass}
                    badgeClass={theme.badgeClass}
                    stageTag="record"
                  />
                </div>
              )}
            </>
          )}
        </div>
      )}
    </SlideLessonContainer>
  );
};
