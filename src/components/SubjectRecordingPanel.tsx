import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Mic,
  RefreshCw,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import { toArabicDigits } from '../data/academyData';
import type { RecordingUploadResponse } from '../services/apiClient';
import { audioService } from '../services/audioService';
import {
  CLIENT_MAX_RECORDING_DURATION_SECONDS,
  type CloudPlaybackState,
  formatRecordingDuration,
  formatRecordingSizeMb,
  makeRecordingKey,
  type PendingLocalRecording,
  pickSupportedRecordingMimeType,
  recordingService,
  type RecordingSubjectId,
  validateLocalRecordingBeforeUpload,
} from '../services/recordingService';
import type { CloudRecordingSummary, TaskStatus } from '../types/academy';

interface SubjectRecordingPanelProps {
  studentId: string;
  dayIndex: number;
  subjectId: RecordingSubjectId;
  taskStatus: TaskStatus;
  cloudRecording?: CloudRecordingSummary;
  teacherName?: string;
  title: string;
  onUploadRecording: (
    subjectId: RecordingSubjectId,
    pending: PendingLocalRecording
  ) => Promise<RecordingUploadResponse>;
  onBeforeAudioStart?: () => void;
  onPendingStateChange?: (pending: PendingLocalRecording | null) => void;
}

export const SubjectRecordingPanel: React.FC<SubjectRecordingPanelProps> = ({
  studentId,
  dayIndex,
  subjectId,
  taskStatus,
  cloudRecording,
  teacherName,
  title,
  onUploadRecording,
  onBeforeAudioStart,
  onPendingStateChange,
}) => {
  const isApproved = taskStatus === 'teacher_approved';

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recorderError, setRecorderError] = useState('');
  const [uploadSuccessMsg, setUploadSuccessMsg] = useState('');
  const [pendingRecording, setPendingRecording] =
    useState<PendingLocalRecording | null>(() =>
      recordingService.getPendingRecording(studentId, dayIndex, subjectId)
    );
  const [playbackState, setPlaybackState] = useState<CloudPlaybackState>(() =>
    recordingService.getPlaybackState()
  );
  const [isLocalPreviewPlaying, setIsLocalPreviewPlaying] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const isMountedRef = useRef(true);
  const recordingSessionTokenRef = useRef(0);
  const recorderAbortedRef = useRef(false);
  const recordingStartedAtRef = useRef(0);
  const timerIntervalRef = useRef<number | null>(null);

  const currentPlaybackKey = `self_${dayIndex}_${subjectId}`;
  const isThisPlaying =
    playbackState.status === 'playing' &&
    playbackState.key === currentPlaybackKey;
  const isThisLoading =
    playbackState.status === 'loading' &&
    playbackState.key === currentPlaybackKey;
  const thisPlaybackError =
    playbackState.status === 'error' &&
    playbackState.key === currentPlaybackKey
      ? playbackState.error
      : undefined;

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
          // Ignore recorder stop errors during teardown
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
    audioService.setChildRecordingActive(isRecording);
  }, [isRecording]);

  useEffect(() => {
    audioService.setChildSelfPlaybackActive(
      isThisPlaying || isThisLoading || isLocalPreviewPlaying
    );
  }, [isThisPlaying, isThisLoading, isLocalPreviewPlaying]);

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
    cleanupRecorderResources(true);
    recordingService.stopPlayback();
    setIsRecording(false);
    setIsLocalPreviewPlaying(false);
    setElapsedSec(0);
    setRecorderError('');
    setUploadSuccessMsg('');
    const existingPending = recordingService.getPendingRecording(
      studentId,
      dayIndex,
      subjectId
    );
    setPendingRecording(existingPending);
    onPendingStateChange?.(existingPending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, dayIndex, subjectId]);

  const performUpload = async (pending: PendingLocalRecording) => {
    setRecorderError('');
    setUploadSuccessMsg('');
    const uploadingEntry: PendingLocalRecording = {
      ...pending,
      uploadStatus: 'uploading',
      errorMessage: undefined,
    };
    setPendingRecording(uploadingEntry);
    onPendingStateChange?.(uploadingEntry);

    try {
      const res = await onUploadRecording(subjectId, uploadingEntry);
      if (!isMountedRef.current) return;

      setPendingRecording(null);
      setIsLocalPreviewPlaying(false);
      onPendingStateChange?.(null);
      setUploadSuccessMsg(
        res.deduplicated
          ? 'هذا التسجيل محفوظ مسبقًا في السحابة.'
          : res.replacedPrevious
          ? 'تم رفع التسجيل الجديد واستبدال التسجيل السابق بنجاح.'
          : 'تم رفع التسجيل الصوتي وحفظه في السحابة بنجاح.'
      );
    } catch (err) {
      if (!isMountedRef.current) return;
      const latest =
        recordingService.getPendingRecording(studentId, dayIndex, subjectId) ?? {
          ...uploadingEntry,
          uploadStatus: 'failed' as const,
          errorMessage:
            err instanceof Error && err.message
              ? err.message
              : 'تعذر رفع التسجيل الصوتي، تم الاحتفاظ به لإعادة المحاولة.',
        };
      setPendingRecording(latest);
      onPendingStateChange?.(latest);
      setRecorderError(
        latest.errorMessage ??
          'تعذر رفع التسجيل الصوتي، تم الاحتفاظ به لإعادة المحاولة.'
      );
    }
  };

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
    if (!isMountedRef.current || isApproved) return;
    onBeforeAudioStart?.();
    recordingService.stopPlayback();

    setRecorderError('');
    setUploadSuccessMsg('');

    if (
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setRecorderError(
        subjectId === 'quran'
          ? 'المتصفح الحالي لا يدعم التسجيل الصوتي بالميكروفون، ولا يمكن إرسال واجب القرآن بدون تسجيل صوتي مرفوع. يرجى استخدام متصفح حديث يدعم الميكروفون ثم إعادة المحاولة.'
          : 'المتصفح لا يدعم التسجيل الصوتي حاليًا.'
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
          setRecorderError(
            'حدث خطأ أثناء التسجيل الصوتي. يمكنك المحاولة مجددًا.'
          );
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

        // Retain raw temporary Blob in memory ONLY (never Base64, never localStorage)
        const savedPending = recordingService.savePendingRecording({
          studentId,
          day: dayIndex,
          subjectId,
          blob,
          durationSec: validation.durationSec,
          mimeType: validation.normalizedMime,
          uploadStatus: 'ready',
        });

        setPendingRecording(savedPending);
        onPendingStateChange?.(savedPending);
        void performUpload(savedPending);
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
          'تعذّر الوصول للميكروفون أو بدء التسجيل. تأكد من السماح بالصوت ثم أعد المحاولة.'
        );
      }
    }
  };

  const handleToggleCloudPlayback = async () => {
    if (isThisPlaying) {
      recordingService.stopPlayback();
      return;
    }
    onBeforeAudioStart?.();
    try {
      await recordingService.playCloudRecording({
        day: dayIndex,
        subjectId,
      });
    } catch {
      // State listener updates playbackState.error cleanly
    }
  };

  const handleDiscardFailedPending = () => {
    recordingService.clearPendingRecording(studentId, dayIndex, subjectId);
    setPendingRecording(null);
    setIsLocalPreviewPlaying(false);
    onPendingStateChange?.(null);
    setRecorderError('');
  };

  // Determine clear UI state label
  let statusBadgeText = 'جاهز للتسجيل';
  let statusBadgeClass = 'bg-slate-200 text-slate-800';
  if (isApproved) {
    statusBadgeText = 'معتمد من المعلمة';
    statusBadgeClass = 'bg-emerald-100 text-emerald-800';
  } else if (isRecording) {
    statusBadgeText = 'يسجل الآن';
    statusBadgeClass = 'bg-rose-100 text-rose-800';
  } else if (pendingRecording?.uploadStatus === 'uploading') {
    statusBadgeText = 'جارٍ الرفع...';
    statusBadgeClass = 'bg-sky-100 text-sky-800';
  } else if (pendingRecording?.uploadStatus === 'failed') {
    statusBadgeText = 'فشل الرفع — يحتاج إعادة المحاولة';
    statusBadgeClass = 'bg-rose-100 text-rose-800';
  } else if (cloudRecording?.hasRecording) {
    statusBadgeText = 'تم الرفع';
    statusBadgeClass = 'bg-emerald-100 text-emerald-800';
  }

  const keySuffix = makeRecordingKey(studentId, dayIndex, subjectId);

  return (
    <div
      data-recording-key={keySuffix}
      className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-bold text-slate-900 text-base">{title}</h4>
          {teacherName && (
            <p className="text-xs text-slate-500 mt-0.5">
              يُحفظ بأمان لتستمع إليه {teacherName}
            </p>
          )}
        </div>
        <span
          className={`px-3 py-1 rounded-lg text-xs font-extrabold ${statusBadgeClass}`}
        >
          {statusBadgeText}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {!isRecording ? (
          <button
            type="button"
            disabled={
              isApproved || pendingRecording?.uploadStatus === 'uploading'
            }
            onClick={handleStartRecording}
            className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Mic className="w-4 h-4" />
            {cloudRecording?.hasRecording
              ? 'إعادة التسجيل واستبدال المقطع'
              : 'ابدأ التسجيل الصوتي'}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleStopRecording}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <Square className="w-4 h-4" />
            إيقاف وحفظ ({formatRecordingDuration(elapsedSec)} / ٠٣:٠٠)
          </button>
        )}

        {pendingRecording?.uploadStatus === 'uploading' && (
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700">
            <Loader2 className="w-4 h-4 animate-spin" />
            جارٍ رفع التسجيل إلى السحابة...
          </span>
        )}

        {pendingRecording?.uploadStatus === 'failed' && (
          <>
            <button
              type="button"
              onClick={() => void performUpload(pendingRecording)}
              className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              إعادة محاولة الرفع
            </button>
            <button
              type="button"
              onClick={handleDiscardFailedPending}
              className="px-3 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" />
              تجاهل المؤقت
            </button>
          </>
        )}
      </div>

      {/* Temporary local preview while upload is pending or failed */}
      {pendingRecording && (
        <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
          <div className="text-xs font-bold text-slate-600">
            معاينة التسجيل المؤقت ({toArabicDigits(Math.round(pendingRecording.durationSec))} ث ·{' '}
            {formatRecordingSizeMb(pendingRecording.sizeBytes)})
          </div>
          <audio
            controls
            src={pendingRecording.previewUrl}
            onPlay={() => {
              audioService.stopAllSpeech();
              setIsLocalPreviewPlaying(true);
            }}
            onPause={() => setIsLocalPreviewPlaying(false)}
            onEnded={() => setIsLocalPreviewPlaying(false)}
            className="h-10 w-full max-w-md"
          />
        </div>
      )}

      {/* Saved Cloud Recording Playback via Short-Lived Signed URL */}
      {cloudRecording?.hasRecording && (
        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-emerald-900 font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              تسجيل محفوظ في السحابة ({toArabicDigits(Math.round(cloudRecording.durationSec))} ث ·{' '}
              {formatRecordingSizeMb(cloudRecording.sizeBytes)})
            </span>
          </div>
          <button
            type="button"
            disabled={isThisLoading}
            onClick={() => void handleToggleCloudPlayback()}
            className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            {isThisLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                جارٍ تجهيز الصوت...
              </>
            ) : isThisPlaying ? (
              <>
                <Square className="w-3.5 h-3.5" />
                إيقاف التشغيل
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                استمع للتسجيل المحفوظ
              </>
            )}
          </button>
        </div>
      )}

      {uploadSuccessMsg && (
        <p className="text-xs text-emerald-700 font-bold">{uploadSuccessMsg}</p>
      )}

      {(recorderError || thisPlaybackError) && (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{recorderError || thisPlaybackError}</span>
        </div>
      )}

      {isApproved ? (
        <p className="text-xs text-emerald-700 font-medium">
          تم اعتماد هذا الواجب مسبقًا من المعلمة ولا يمكن استبدال تسجيله.
        </p>
      ) : (
        <p className="text-xs text-slate-500">
          {subjectId === 'quran'
            ? 'الحد الأقصى للتسجيل ٢.٥ ميجابايت و٣ دقائق. يجب إتمام التسجيل ورفعه وحفظه في السحابة قبل تفعيل زر الإرسال للمعلمة؛ ورفع الصوت وحده لا يعتمد الواجب تلقائيًا.'
            : 'الحد الأقصى للتسجيل ٢.٥ ميجابايت و٣ دقائق. رفع الصوت لا يعتمد الواجب تلقائيًا؛ تأكد من الضغط على زر الإرسال للمعلمة بعد الرفع.'}
        </p>
      )}
    </div>
  );
};
