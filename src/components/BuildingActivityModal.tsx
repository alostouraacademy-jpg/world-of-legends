import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Lock,
  MessageSquareText,
  Pause,
  Play,
  Repeat,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import {
  BUILDINGS,
  CLASSROOMS,
  CLASSROOM_LIST,
  TEN_DAY_CURRICULUM,
  formatArabicNoteDateTime,
  getStaffForAssignment,
  getStatusLabel,
  getTeacherNoteAuthorLabel,
  toArabicDigits,
} from '../data/academyData';
import { audioService, type QuranPlaybackStatus } from '../services/audioService';
import type {
  AutoTaskSubmitResponse,
  ManualTaskSubmitRequest,
  ManualTaskSubmitResponse,
  RecordingUploadResponse,
} from '../services/apiClient';
import {
  type PendingLocalRecording,
  recordingService,
  type RecordingSubjectId,
} from '../services/recordingService';
import {
  AvatarConfig,
  BuildingId,
  ClassroomId,
  EnglishAutoAnswerPayload,
  StudentRecord,
  type TaskProgress,
} from '../types/academy';
import {
  getNoorReviewStamp,
  markNoorReviewSeen,
} from '../services/studentFirestoreService';
import { SubjectRecordingPanel } from './SubjectRecordingPanel';
import {
  AcademyDayGateNotice,
  getAcademyDayAccessMode,
  isAcademyDayAccessAllowed,
  type AcademyDayGateProps,
} from './AcademyDayGate';

export interface QuranSubmissionReadiness {
  hasConfirmedCloudRecording: boolean;
  canSubmit: boolean;
  blockingReason: string | null;
}

export function getQuranSubmissionReadiness(params: {
  taskStatus: TaskProgress['status'];
  cloudRecording?: TaskProgress['recording'];
  pendingRecording: PendingLocalRecording | null;
  isSubmitting: boolean;
}): QuranSubmissionReadiness {
  const rec = params.cloudRecording;
  const hasConfirmedCloudRecording = Boolean(
    rec?.hasRecording &&
      typeof rec.sha256 === 'string' &&
      rec.sha256.trim().length > 0 &&
      typeof rec.mimeType === 'string' &&
      rec.mimeType.trim().length > 0 &&
      typeof rec.sizeBytes === 'number' &&
      Number.isFinite(rec.sizeBytes) &&
      rec.sizeBytes > 0 &&
      typeof rec.durationSec === 'number' &&
      Number.isFinite(rec.durationSec) &&
      rec.durationSec > 0
  );

  if (params.taskStatus === 'teacher_approved') {
    return {
      hasConfirmedCloudRecording,
      canSubmit: false,
      blockingReason: null,
    };
  }

  if (params.isSubmitting) {
    return {
      hasConfirmedCloudRecording,
      canSubmit: false,
      blockingReason: null,
    };
  }

  if (params.pendingRecording?.uploadStatus === 'uploading') {
    return {
      hasConfirmedCloudRecording,
      canSubmit: false,
      blockingReason:
        'جارٍ رفع تسجيل التلاوة وحفظه في السحابة؛ سيتفعّل زر الإرسال فور اكتمال الحفظ.',
    };
  }

  if (params.pendingRecording?.uploadStatus === 'failed') {
    return {
      hasConfirmedCloudRecording,
      canSubmit: false,
      blockingReason:
        'فشل رفع التسجيل الصوتي أو حفظه؛ اضغط «إعادة محاولة الرفع» أو أعد التسجيل لإتاحة الإرسال للمعلمة.',
    };
  }

  if (params.pendingRecording !== null) {
    return {
      hasConfirmedCloudRecording,
      canSubmit: false,
      blockingReason:
        'التسجيل الصوتي ما زال مؤقتًا ولم يكتمل رفعه وحفظه في السحابة بعد.',
    };
  }

  if (!hasConfirmedCloudRecording) {
    return {
      hasConfirmedCloudRecording: false,
      canSubmit: false,
      blockingReason:
        'التسجيل الصوتي إلزامي: سجّل تلاوة الآية وانتظر اكتمال الرفع والحفظ في السحابة لتفعيل زر الإرسال للمعلمة.',
    };
  }

  return {
    hasConfirmedCloudRecording: true,
    canSubmit: true,
    blockingReason: null,
  };
}

type NoorSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'noor' }
>['submission'];
type QuranSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'quran' }
>['submission'];

interface BuildingActivityModalProps extends AcademyDayGateProps {
  buildingId: BuildingId;
  student: StudentRecord;
  onUpdateAvatar: (avatar: AvatarConfig) => void | Promise<void>;
  onSubmitAutoTask: (
    subjectId: 'english' | 'math',
    answer: EnglishAutoAnswerPayload | { number: number },
    dayOverride?: number
  ) => Promise<AutoTaskSubmitResponse>;
  onSubmitManualTask: (
    subjectId: 'noor' | 'quran',
    submission: NoorSubmissionPayload | QuranSubmissionPayload,
    dayOverride?: number
  ) => Promise<ManualTaskSubmitResponse>;
  onUploadRecording: (
    subjectId: RecordingSubjectId,
    pending: PendingLocalRecording
  ) => Promise<RecordingUploadResponse>;
  onTeleportToDistrict: (classroomId: ClassroomId) => void;
  onTeleportToBuilding: (buildingId: BuildingId) => void;
  onSelectDay: (day: number) => void | Promise<void>;
  onMarkNoorNotificationSeen?: (day: number, reviewedAt: string) => void;
  onClose: () => void;
}

export const BuildingActivityModal: React.FC<BuildingActivityModalProps> = ({
  buildingId,
  student,
  academySettings,
  academySettingsLoaded,
  academySettingsError,
  onRetryAcademySettings,
  isSupervisorPreview,
  onUpdateAvatar,
  onSubmitAutoTask,
  onSubmitManualTask,
  onUploadRecording,
  onTeleportToDistrict,
  onTeleportToBuilding,
  onSelectDay,
  onMarkNoorNotificationSeen,
  onClose,
}) => {
  const building = BUILDINGS[buildingId];
  const dayIndex = student.currentDay;
  const gateProps: AcademyDayGateProps = {
    academySettings,
    academySettingsLoaded,
    academySettingsError,
    onRetryAcademySettings,
    isSupervisorPreview,
  };
  const isLearningBuilding =
    buildingId !== 'castle' && buildingId !== 'heroes_arena';
  const gateMode = getAcademyDayAccessMode(gateProps);
  const isDayAllowed = isAcademyDayAccessAllowed(dayIndex, gateProps);
  const curriculum =
    TEN_DAY_CURRICULUM.find((d) => d.day === dayIndex) || TEN_DAY_CURRICULUM[0];
  const dayTasks = student.days[dayIndex];

  // Submission & Feedback State
  const [submittingSubject, setSubmittingSubject] = useState<
    'english' | 'math' | 'noor' | 'quran' | null
  >(null);
  const [submitError, setSubmitError] = useState('');

  // English Quiz State
  const [englishSolved, setEnglishSolved] = useState(
    () =>
      dayTasks.english.status === 'auto_approved' ||
      dayTasks.english.status === 'teacher_approved'
  );
  const [englishFeedback, setEnglishFeedback] = useState('');

  // Math Quiz State
  const [mathSolved, setMathSolved] = useState(
    () =>
      dayTasks.math.status === 'auto_approved' ||
      dayTasks.math.status === 'teacher_approved'
  );
  const [mathFeedback, setMathFeedback] = useState('');

  // Noor Al-Bayan State
  const [tappedSyllables, setTappedSyllables] = useState<number[]>([]);
  const [noorFeedback, setNoorFeedback] = useState('');

  // Quran & Noor Recording Pending State
  const [isQuranPlaying, setIsQuranPlaying] = useState(false);
  const [isQuranLoop, setIsQuranLoop] = useState<boolean>(() =>
    audioService.getQuranLoop()
  );
  const [activeVerseIdx, setActiveVerseIdx] = useState<number>(-1);
  const [quranStatus, setQuranStatus] = useState<QuranPlaybackStatus>(() =>
    audioService.getQuranStatus()
  );
  const [quranFeedback, setQuranFeedback] = useState('');
  const [pendingNoorRecording, setPendingNoorRecording] =
    useState<PendingLocalRecording | null>(() =>
      recordingService.getPendingRecording(student.id, dayIndex, 'noor')
    );
  const [pendingQuranRecording, setPendingQuranRecording] =
    useState<PendingLocalRecording | null>(() =>
      recordingService.getPendingRecording(student.id, dayIndex, 'quran')
    );
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    const unsubscribeQuran = audioService.subscribeQuranStatus((status) => {
      if (isMountedRef.current) {
        setQuranStatus(status);
        if (typeof status.loop === 'boolean') {
          setIsQuranLoop(status.loop);
        }
        if (status.state !== 'playing') {
          setIsQuranPlaying(false);
          setActiveVerseIdx(-1);
        }
      }
    });
    return () => {
      isMountedRef.current = false;
      unsubscribeQuran();
      recordingService.stopPlayback();
      audioService.stopQuran();
      audioService.stopAllSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalApprovedForMilestone = Object.values(student.days).reduce(
    (sum, d) =>
      sum +
      Object.values(d).filter(
        (t) => t.status === 'auto_approved' || t.status === 'teacher_approved'
      ).length,
    0
  );
  const announcedApprovalInModalRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (isLearningBuilding && !isDayAllowed) return;
    if (building.id === 'languages_tower') {
      audioService.enqueueCatalogSequence(['english_intro', 'english_explore'], {
        dedupeWindowMs: 2500,
      });
    } else if (building.id === 'dome_of_light') {
      audioService.playCatalogClip('quran_intro', { dedupeWindowMs: 2500 });
      if (dayTasks.quran.status === 'teacher_approved') {
        const approvalKey = `${student.id}:${dayIndex}:quran:${dayTasks.quran.reviewedAt ?? 'approved'}`;
        if (!announcedApprovalInModalRef.current.has(approvalKey)) {
          announcedApprovalInModalRef.current.add(approvalKey);
          audioService.playCatalogClip('teacher_approval', { dedupeWindowMs: 3000 });
        }
      }
    } else if (building.id === 'reading_house') {
      const noorStamp = getNoorReviewStamp(dayTasks.noor);
      if (noorStamp) {
        markNoorReviewSeen(student.id, dayIndex, noorStamp);
        onMarkNoorNotificationSeen?.(dayIndex, noorStamp);
      }
      if (dayTasks.noor.status === 'teacher_approved') {
        const approvalKey = `${student.id}:${dayIndex}:noor:${dayTasks.noor.reviewedAt ?? 'approved'}`;
        if (!announcedApprovalInModalRef.current.has(approvalKey)) {
          announcedApprovalInModalRef.current.add(approvalKey);
          audioService.playCatalogClip('teacher_approval', { dedupeWindowMs: 3000 });
        }
      }
    } else if (building.id === 'numbers_city') {
      audioService.playCatalogClip('math_intro', { dedupeWindowMs: 2500 });
    } else if (building.id === 'heroes_arena') {
      if (student.badges.length > 0 || totalApprovedForMilestone > 0) {
        audioService.playCatalogClip('legend_progress', { dedupeWindowMs: 2500 });
      }
    }
    return () => {
      recordingService.stopPlayback();
      audioService.stopQuran();
      audioService.stopAllSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [building.id]);

  useEffect(() => {
    audioService.stopQuran();
    setIsQuranPlaying(false);
    setActiveVerseIdx(-1);
    setSubmitError('');
    setEnglishFeedback('');
    setMathFeedback('');
    setNoorFeedback('');
    setQuranFeedback('');
    setTappedSyllables([]);
    setPendingNoorRecording(
      recordingService.getPendingRecording(student.id, dayIndex, 'noor')
    );
    setPendingQuranRecording(
      recordingService.getPendingRecording(student.id, dayIndex, 'quran')
    );
    setEnglishSolved(
      dayTasks.english.status === 'auto_approved' ||
        dayTasks.english.status === 'teacher_approved'
    );
    setMathSolved(
      dayTasks.math.status === 'auto_approved' ||
        dayTasks.math.status === 'teacher_approved'
    );
  }, [
    student.id,
    dayIndex,
    buildingId,
    dayTasks.english.status,
    dayTasks.math.status,
  ]);

  const handleToggleQuran = () => {
    if (isQuranPlaying) {
      audioService.stopQuran();
      setIsQuranPlaying(false);
      setActiveVerseIdx(-1);
    } else {
      recordingService.stopPlayback();
      setIsQuranPlaying(true);
      audioService.playCalmQuran(
        curriculum.quran.audioSlotKey,
        curriculum.quran.verses,
        (idx) => {
          if (isMountedRef.current) setActiveVerseIdx(idx);
        },
        () => {
          if (isMountedRef.current) {
            setIsQuranPlaying(false);
            setActiveVerseIdx(-1);
          }
        },
        (status) => {
          if (isMountedRef.current) setQuranStatus(status);
        },
        { loop: isQuranLoop }
      );
    }
  };

  const handleToggleQuranLoop = () => {
    const nextLoop = !isQuranLoop;
    setIsQuranLoop(nextLoop);
    audioService.setQuranLoop(nextLoop);
  };



  const handleEnglishPick = async (letter: string, word: string) => {
    if (submittingSubject) return;
    audioService.speakEnglish(`${letter}. ${word}`);
    setSubmitError('');
    setSubmittingSubject('english');

    try {
      const res = await onSubmitAutoTask('english', { letter }, dayIndex);
      if (!isMountedRef.current) return;

      if (res.approved) {
        setEnglishSolved(true);
        const starsSuffix =
          res.starsAwarded > 0
            ? ` (+${toArabicDigits(res.starsAwarded)} نجوم)`
            : ' (مكتمل مسبقًا)';
        setEnglishFeedback(`${res.feedback}${starsSuffix}`);
        audioService.playCelebration();
        audioService.playCatalogClip('activity_success');
      } else {
        setEnglishSolved(false);
        setEnglishFeedback(
          res.feedback ||
            `هذه الكلمة هي ${word}، ابحث عن حرف ${curriculum.english.letter}`
        );
        audioService.playCatalogClip('try_again');
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر إرسال الإجابة للخادم، يرجى المحاولة مرة أخرى.'
      );
    } finally {
      if (isMountedRef.current) {
        setSubmittingSubject(null);
      }
    }
  };

  const handleMathPick = async (num: number) => {
    if (submittingSubject) return;
    setSubmitError('');
    setSubmittingSubject('math');

    try {
      const res = await onSubmitAutoTask('math', { number: num }, dayIndex);
      if (!isMountedRef.current) return;

      if (res.approved) {
        setMathSolved(true);
        const starsSuffix =
          res.starsAwarded > 0
            ? ` (+${toArabicDigits(res.starsAwarded)} نجوم)`
            : ' (مكتمل مسبقًا)';
        setMathFeedback(`${res.feedback}${starsSuffix}`);
        audioService.playCelebration();
        audioService.playCatalogClip('activity_success');
      } else {
        setMathSolved(false);
        setMathFeedback(res.feedback || 'حَاوِلْ مَرَّةً أُخْرَى! عُدَّ النُّجُومَ بِعِنَايَةٍ.');
        audioService.playCatalogClip('try_again');
      }
    } catch (err) {
      if (!isMountedRef.current) return;
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر إرسال الإجابة للخادم، يرجى المحاولة مرة أخرى.'
      );
    } finally {
      if (isMountedRef.current) {
        setSubmittingSubject(null);
      }
    }
  };

  const handleNoorSubmit = async () => {
    if (submittingSubject || dayTasks.noor.status === 'teacher_approved') return;
    setSubmitError('');
    setNoorFeedback('');

    if (pendingNoorRecording?.uploadStatus === 'uploading') {
      setSubmitError('يرجى الانتظار حتى يكتمل رفع التسجيل الصوتي إلى السحابة.');
      return;
    }
    if (pendingNoorRecording?.uploadStatus === 'failed') {
      setSubmitError(
        'يوجد تسجيل صوتي لم يكتمل رفعه بعد. يرجى الضغط على «إعادة محاولة الرفع» ثم إعادة محاولة إرسال الواجب.'
      );
      return;
    }

    const expectedCount = curriculum.noor.syllables.length;
    if (tappedSyllables.length < expectedCount) {
      setSubmitError(
        'اضغط على جميع مقاطع الدرس للاستماع إليها وقراءتها قبل الإرسال للمعلمة.'
      );
      return;
    }

    setSubmittingSubject('noor');
    try {
      if (pendingNoorRecording && onUploadRecording) {
        const uploadingState: PendingLocalRecording = {
          ...pendingNoorRecording,
          uploadStatus: 'uploading',
          errorMessage: undefined,
        };
        setPendingNoorRecording(uploadingState);
        await onUploadRecording('noor', uploadingState);
        if (!isMountedRef.current) return;
        setPendingNoorRecording(null);
      }

      const res = await onSubmitManualTask(
        'noor',
        {
          confirmedComplete: true,
          tappedSyllables,
        },
        dayIndex
      );
      if (!isMountedRef.current) return;

      const starsNote =
        res.starsAwarded > 0
          ? ` (+${toArabicDigits(res.starsAwarded)} نجمة تشجيعية للإرسال · بانتظار اعتماد المعلمة)`
          : ' (تم تحديث التسليم · بانتظار اعتماد المعلمة)';
      setNoorFeedback(`${res.feedback}${starsNote}`);
      audioService.playSuccess();
      audioService.playCatalogClip('submit_homework');
    } catch (err) {
      if (!isMountedRef.current) return;
      if (pendingNoorRecording) {
        setPendingNoorRecording(
          recordingService.getPendingRecording(student.id, dayIndex, 'noor')
        );
      }
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر رفع التسجيل أو إرسال قراءة نور البيان، يرجى المحاولة مرة أخرى دون فقد التسجيل.'
      );
    } finally {
      if (isMountedRef.current) {
        setSubmittingSubject(null);
      }
    }
  };

  const quranReadiness = getQuranSubmissionReadiness({
    taskStatus: dayTasks.quran.status,
    cloudRecording: dayTasks.quran.recording,
    pendingRecording: pendingQuranRecording,
    isSubmitting: submittingSubject === 'quran',
  });

  const handleQuranSubmit = async () => {
    if (dayTasks.quran.status === 'teacher_approved' || submittingSubject) return;
    setSubmitError('');
    setQuranFeedback('');

    if (!quranReadiness.canSubmit) {
      setSubmitError(
        quranReadiness.blockingReason ||
          'يجب تسجيل تلاوة الآية ورفعها وحفظها بنجاح قبل إرسال واجب القرآن للمعلمة.'
      );
      return;
    }

    setSubmittingSubject('quran');

    const ayahNumber: 285 | 286 = dayIndex <= 5 ? 285 : 286;

    try {
      const res = await onSubmitManualTask(
        'quran',
        {
          confirmedComplete: true,
          surahId: '2',
          ayahNumber,
          ayahRange: curriculum.quran.ayahRange,
          recitationMode: 'recorded',
        },
        dayIndex
      );
      if (!isMountedRef.current) return;

      const starsNote =
        res.starsAwarded > 0
          ? ` (+${toArabicDigits(res.starsAwarded)} نجمة تشجيعية للإرسال · بانتظار اعتماد المعلمة)`
          : ' (تم تحديث التسليم · بانتظار اعتماد المعلمة)';
      setQuranFeedback(`${res.feedback}${starsNote}`);
      audioService.playSuccess();
      audioService.playCatalogClip('submit_homework');
    } catch (err) {
      if (!isMountedRef.current) return;
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر إرسال التسميع للمعلمة، يرجى المحاولة مرة أخرى.'
      );
    } finally {
      if (isMountedRef.current) {
        setSubmittingSubject(null);
      }
    }
  };

  const outfitColors = ['#2563EB', '#EC4899', '#F59E0B', '#10B981', '#8B5CF6', '#EF4444'];
  const hairColors = ['#27272A', '#5C4033', '#78350F', '#18181B'];
  const backpackColors = ['#F97316', '#0EA5E9', '#A855F7', '#FACC15', '#14B8A6'];

  const totalApproved = Object.values(student.days).reduce(
    (sum, d) =>
      sum +
      Object.values(d).filter(
        (t) => t.status === 'auto_approved' || t.status === 'teacher_approved'
      ).length,
    0
  );

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/75 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="px-6 py-5 bg-slate-900 text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold font-display">{building.name}</h2>
            <p className="text-sm text-slate-300 mt-0.5">
              {building.subtitle} · اليوم {toArabicDigits(dayIndex)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-6">
          {isLearningBuilding && !isDayAllowed ? (
            <AcademyDayGateNotice
              mode={gateMode}
              day={dayIndex}
              subjectLabelAr={building.name}
              errorMessage={academySettingsError}
              onRetry={onRetryAcademySettings}
              onClose={onClose}
            />
          ) : (
          <>
          {/* 1. LANGUAGES TOWER (ENGLISH) */}
          {buildingId === 'languages_tower' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-sky-50 border border-sky-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="text-center sm:text-right">
                  <div className="text-xs font-bold text-sky-700 mb-1">
                    درس اليوم {toArabicDigits(dayIndex)} — اللغة الإنجليزية
                  </div>
                  <div className="text-3xl font-extrabold text-slate-900">
                    {curriculum.english.letter} — {curriculum.english.word} {curriculum.english.emoji}
                  </div>
                  <div className="text-sm text-slate-600 mt-1">
                    المعنى بالعربية: {curriculum.english.arabicMeaning}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      audioService.speakEnglish(
                        `${curriculum.english.letter}. ${curriculum.english.word}`
                      )
                    }
                    className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>نطق الحرف والكلمة</span>
                  </button>
                </div>
              </div>

              <div>
                <h3 className="text-base font-bold text-slate-900 mb-3">
                  اختر البطاقة الصحيحة التي تبدأ بالحرف ({curriculum.english.letter}):
                </h3>
                <div className="grid grid-cols-3 gap-3">
                  {curriculum.english.options.map((opt) => (
                    <button
                      key={opt.letter}
                      type="button"
                      disabled={submittingSubject === 'english'}
                      onClick={() => handleEnglishPick(opt.letter, opt.word)}
                      className="p-4 rounded-xl border-2 border-slate-200 hover:border-sky-500 disabled:opacity-60 disabled:cursor-wait bg-white text-center transition-colors cursor-pointer"
                    >
                      <div className="text-3xl font-extrabold text-sky-700">
                        {opt.letter}
                      </div>
                      <div className="text-sm font-bold text-slate-800 mt-1">
                        {opt.word}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {submittingSubject === 'english' && (
                <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-sky-800">
                  جارٍ التحقق من الإجابة وحفظ التقدم في السحابة...
                </div>
              )}

              {submitError && (
                <div
                  role="alert"
                  className="p-4 rounded-xl border bg-rose-50 border-rose-200 text-rose-800 text-sm font-bold"
                >
                  {submitError}
                </div>
              )}

              {englishFeedback && (
                <div
                  className={`p-4 rounded-xl border text-sm font-bold ${
                    englishSolved
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {englishFeedback}
                </div>
              )}

              {dayTasks.english.teacherNote && (
                <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-950 text-xs sm:text-sm space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-emerald-800">
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquareText className="w-4 h-4 shrink-0" />
                      <span>
                        ملاحظة المعلمة ({getTeacherNoteAuthorLabel(dayTasks.english, student.classroomId, 'english')})
                      </span>
                    </span>
                    {(dayTasks.english.noteUpdatedAt ||
                      dayTasks.english.reviewedAt ||
                      dayTasks.english.updatedAt) && (
                      <span className="text-[11px] font-bold text-emerald-700/80">
                        {formatArabicNoteDateTime(
                          dayTasks.english.noteUpdatedAt ||
                            dayTasks.english.reviewedAt ||
                            dayTasks.english.updatedAt
                        )}
                      </span>
                    )}
                  </div>
                  <p className="font-semibold text-slate-800">{dayTasks.english.teacherNote}</p>
                </div>
              )}

              <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-sm">
                <span className="text-slate-600">
                  الحالة الحالية: <strong>{getStatusLabel(dayTasks.english.status)}</strong>
                </span>
                <span className="text-slate-500">
                  المعلمة: {getStaffForAssignment(student.classroomId, 'english')?.name}
                </span>
              </div>
            </div>
          )}

          {/* 2. READING HOUSE (NOOR AL-BAYAN) */}
          {buildingId === 'reading_house' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-orange-50 border border-orange-200">
                <div className="text-xs font-bold text-orange-700 mb-1">
                  نور البيان — {curriculum.noor.lessonTitle}
                </div>
                <div className="text-3xl font-extrabold text-slate-900 mt-2 font-display">
                  {curriculum.noor.sampleWord}
                </div>
                <p className="text-sm text-slate-600 mt-2">
                  اضغط على كل مقطع لسماعه وقراءته بصوت عالٍ ثم أرسل إنجازك لمعلمتك:
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {curriculum.noor.syllables.map((syl, idx) => {
                  const active = tappedSyllables.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        recordingService.stopPlayback();
                        audioService.speakArabic(syl);
                        if (!active) setTappedSyllables([...tappedSyllables, idx]);
                      }}
                      className={`p-5 rounded-xl border-2 text-3xl font-extrabold transition-colors cursor-pointer ${
                        active
                          ? 'bg-orange-500 text-white border-orange-600'
                          : 'bg-white text-slate-900 border-slate-200 hover:border-orange-400'
                      }`}
                    >
                      {syl}
                    </button>
                  );
                })}
              </div>

              <SubjectRecordingPanel
                studentId={student.id}
                dayIndex={dayIndex}
                subjectId="noor"
                taskStatus={dayTasks.noor.status}
                cloudRecording={dayTasks.noor.recording}
                teacherName={getStaffForAssignment(student.classroomId, 'noor')?.name}
                title="تسجيل قراءة نور البيان بالصوت (اختياري قبل الإرسال للمعلمة)"
                onUploadRecording={onUploadRecording}
                onBeforeAudioStart={() => audioService.stopAllSpeech()}
                onPendingStateChange={setPendingNoorRecording}
              />

              {submitError && (
                <div
                  role="alert"
                  className="p-4 rounded-xl border bg-rose-50 border-rose-200 text-rose-800 text-sm font-bold"
                >
                  {submitError}
                </div>
              )}

              {noorFeedback && (
                <div className="p-4 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-sm font-bold">
                  {noorFeedback}
                </div>
              )}

              {dayTasks.noor.teacherNote && (
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-950 text-xs sm:text-sm space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-amber-900">
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquareText className="w-4 h-4 shrink-0" />
                      <span>
                        ملاحظة المعلمة ({getTeacherNoteAuthorLabel(dayTasks.noor, student.classroomId, 'noor')})
                      </span>
                    </span>
                    {(dayTasks.noor.noteUpdatedAt ||
                      dayTasks.noor.reviewedAt ||
                      dayTasks.noor.updatedAt) && (
                      <span className="text-[11px] font-bold text-amber-800/80">
                        {formatArabicNoteDateTime(
                          dayTasks.noor.noteUpdatedAt ||
                            dayTasks.noor.reviewedAt ||
                            dayTasks.noor.updatedAt
                        )}
                      </span>
                    )}
                  </div>
                  <p className="font-semibold text-slate-900">{dayTasks.noor.teacherNote}</p>
                </div>
              )}

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-200">
                <div className="text-sm text-slate-600">
                  الحالة: <strong>{getStatusLabel(dayTasks.noor.status)}</strong>
                  <div className="text-xs text-slate-500 mt-0.5">
                    المعلمة: {getStaffForAssignment(student.classroomId, 'noor')?.name}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={
                      submittingSubject === 'noor' ||
                      dayTasks.noor.status === 'teacher_approved' ||
                      pendingNoorRecording?.uploadStatus === 'uploading'
                    }
                    onClick={handleNoorSubmit}
                    className="px-5 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    {dayTasks.noor.status === 'teacher_approved'
                      ? 'تم اعتماد القراءة من المعلمة'
                      : submittingSubject === 'noor'
                      ? 'جارٍ رفع التسجيل وإرساله للمعلمة...'
                      : 'إنهاء التسجيل وإرساله للمعلمة'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 3. DOME OF LIGHT (QURAN + MINSHAWI PLAYER + RECITATION RECORDER) */}
          {buildingId === 'dome_of_light' && (
            <div className="space-y-5">
              {/* Calm Independent Quran Player */}
              <div className="p-5 rounded-2xl bg-teal-950 text-white space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-teal-300 font-semibold">
                        مشغل القرآن الهادئ · تلاوة الشيخ محمد صديق المنشاوي
                      </span>
                    </div>
                    <h3 className="text-xl font-bold mt-1 font-display">
                      {curriculum.quran.surahName} ({curriculum.quran.ayahRange})
                    </h3>
                    <p className="text-xs text-teal-200/90 mt-1">
                      {dayIndex <= 5
                        ? 'ورد الأسبوع الأول: تلاوة الآية ٢٨٥ مع ترديد الأطفال'
                        : 'ورد الأسبوع الثاني: تلاوة الآية ٢٨٦ مع مراجعة الآية ٢٨٥ وترديد الأطفال'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleToggleQuran}
                      className="px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer"
                    >
                      {isQuranPlaying ? (
                        <>
                          <Pause className="w-4 h-4" /> إيقاف التلاوة
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4" /> استمع للتلاوة الهادئة
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      aria-pressed={isQuranLoop}
                      onClick={handleToggleQuranLoop}
                      className={`px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-2 cursor-pointer border transition-colors ${
                        isQuranLoop
                          ? 'bg-amber-400 text-slate-950 border-amber-300 hover:bg-amber-300'
                          : 'bg-teal-900/80 text-teal-100 border-teal-700 hover:bg-teal-800'
                      }`}
                    >
                      <Repeat className="w-4 h-4" />
                      {isQuranLoop ? 'التكرار مفعّل' : 'تكرار التلاوة'}
                    </button>
                  </div>
                </div>

                {quranStatus.state === 'playing' && quranStatus.message && (
                  <div
                    role="status"
                    className="px-3.5 py-2 rounded-xl bg-teal-900/70 border border-teal-500/40 text-teal-100 text-xs sm:text-sm font-medium"
                  >
                    {quranStatus.message}
                  </div>
                )}

                {(quranStatus.state === 'unavailable' ||
                  quranStatus.state === 'error') &&
                  quranStatus.message && (
                    <div
                      role="status"
                      className="px-3.5 py-2.5 rounded-xl bg-teal-900/80 border border-teal-400/40 text-amber-200 text-xs sm:text-sm font-medium"
                    >
                      {quranStatus.message}
                    </div>
                  )}

                <div className="space-y-2.5 pt-2">
                  {curriculum.quran.verses.map((v, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-xl text-lg leading-loose font-display transition-colors ${
                        activeVerseIdx === idx
                          ? 'bg-teal-800/90 text-amber-200 border border-teal-400'
                          : 'bg-teal-900/50 text-teal-50'
                      }`}
                    >
                      {v}
                    </div>
                  ))}
                </div>
              </div>

              {/* Child Cloud Voice Recording Section */}
              <SubjectRecordingPanel
                studentId={student.id}
                dayIndex={dayIndex}
                subjectId="quran"
                taskStatus={dayTasks.quran.status}
                cloudRecording={dayTasks.quran.recording}
                teacherName={getStaffForAssignment(student.classroomId, 'quran')?.name}
                title={`تسجيل تسميع الطفل (${curriculum.quran.surahName} - ${curriculum.quran.ayahRange})`}
                onUploadRecording={onUploadRecording}
                onBeforeAudioStart={() => {
                  audioService.stopQuran();
                  audioService.stopAllSpeech();
                  setIsQuranPlaying(false);
                  setActiveVerseIdx(-1);
                }}
                onPendingStateChange={setPendingQuranRecording}
              />

              {submitError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl border bg-rose-50 border-rose-200 text-rose-800 text-sm font-bold"
                >
                  {submitError}
                </div>
              )}

              {quranFeedback && (
                <div className="p-3.5 rounded-xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-sm font-bold">
                  {quranFeedback}
                </div>
              )}

              {dayTasks.quran.teacherNote && (
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-950 text-xs sm:text-sm space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-amber-900">
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquareText className="w-4 h-4 shrink-0" />
                      <span>
                        ملاحظة المعلمة ({getTeacherNoteAuthorLabel(dayTasks.quran, student.classroomId, 'quran')})
                      </span>
                    </span>
                    {(dayTasks.quran.noteUpdatedAt ||
                      dayTasks.quran.reviewedAt ||
                      dayTasks.quran.updatedAt) && (
                      <span className="text-[11px] font-bold text-amber-800/80">
                        {formatArabicNoteDateTime(
                          dayTasks.quran.noteUpdatedAt ||
                            dayTasks.quran.reviewedAt ||
                            dayTasks.quran.updatedAt
                        )}
                      </span>
                    )}
                  </div>
                  <p className="font-semibold text-slate-900">{dayTasks.quran.teacherNote}</p>
                </div>
              )}

              {quranReadiness.blockingReason &&
                dayTasks.quran.status !== 'teacher_approved' && (
                  <div
                    role="status"
                    className="p-3 rounded-xl border bg-amber-50 border-amber-200 text-amber-900 text-xs font-bold"
                  >
                    {quranReadiness.blockingReason}
                  </div>
                )}

              <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <span className="text-sm text-slate-600">
                  الحالة: <strong>{getStatusLabel(dayTasks.quran.status)}</strong>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!quranReadiness.canSubmit}
                    onClick={handleQuranSubmit}
                    className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {dayTasks.quran.status === 'teacher_approved'
                      ? 'تم اعتماد التسميع من المعلمة'
                      : submittingSubject === 'quran'
                      ? 'جارٍ الإرسال للمعلمة...'
                      : 'إرسال التسميع للمعلمة'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. NUMBERS CITY (MATH) */}
          {buildingId === 'numbers_city' && (() => {
            const isComparisonSymbol =
              (curriculum.math.question.includes('الرمز') || curriculum.math.title.includes('المقارنة')) &&
              curriculum.math.options.length === 3 &&
              curriculum.math.options.includes(1) &&
              curriculum.math.options.includes(2) &&
              curriculum.math.options.includes(3);

            const isSingleCounting = curriculum.math.visualCountB === 0;

            const isGreaterOrSmallerPick =
              curriculum.math.title.includes('العدد الأكبر') ||
              curriculum.math.title.includes('العدد الأصغر');

            return (
              <div className="space-y-5">
                <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-violet-50 to-purple-50 border border-violet-200 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-100 text-violet-800 text-xs font-bold">
                      <span>مدينة الأرقام</span>
                      <span>·</span>
                      <span>{curriculum.math.title}</span>
                    </div>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display leading-snug">
                    {curriculum.math.question}
                  </h3>

                  {/* 1. Single Counting Representation */}
                  {isSingleCounting && (
                    <div className="mt-4 p-4 rounded-xl bg-white border border-violet-200 flex flex-col items-center gap-3">
                      <div className="text-xs font-bold text-slate-500">عدّ النجوم اللامعة ⭐:</div>
                      <div className="flex flex-wrap items-center justify-center gap-3">
                        {Array.from({ length: curriculum.math.visualCountA }).map((_, i) => (
                          <div
                            key={i}
                            className="relative flex items-center justify-center p-2 rounded-xl bg-amber-50 border border-amber-200"
                          >
                            <Star className="w-8 h-8 text-amber-500 fill-amber-400 drop-shadow-xs" />
                            <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-amber-500 text-white text-[11px] font-extrabold flex items-center justify-center shadow-xs">
                              {toArabicDigits(i + 1)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 2. Comparison Symbol Representation */}
                  {isComparisonSymbol && (
                    <div className="mt-4 grid grid-cols-3 items-center gap-2 sm:gap-4">
                      {/* Group A */}
                      <div className="p-3 sm:p-4 rounded-xl bg-white border border-violet-200 text-center">
                        <div className="text-xs font-bold text-violet-700 mb-2">المجموعة الأولى</div>
                        <div className="flex flex-wrap items-center justify-center gap-1 min-h-[36px]">
                          {Array.from({ length: curriculum.math.visualCountA }).map((_, i) => (
                            <Star key={i} className="w-5 h-5 text-amber-500 fill-amber-400" />
                          ))}
                        </div>
                        <div className="mt-2 text-2xl font-extrabold text-slate-800 font-display">
                          {toArabicDigits(curriculum.math.visualCountA)}
                        </div>
                      </div>

                      {/* Middle Comparison Box */}
                      <div className="p-3 sm:p-4 rounded-xl bg-violet-100/80 border-2 border-dashed border-violet-400 text-center flex flex-col items-center justify-center">
                        <div className="text-2xl font-black text-violet-700 font-mono">؟</div>
                        <div className="text-[11px] font-bold text-violet-800 mt-1">اختر الرمز</div>
                      </div>

                      {/* Group B */}
                      <div className="p-3 sm:p-4 rounded-xl bg-white border border-violet-200 text-center">
                        <div className="text-xs font-bold text-sky-700 mb-2">المجموعة الثانية</div>
                        <div className="flex flex-wrap items-center justify-center gap-1 min-h-[36px]">
                          {Array.from({ length: curriculum.math.visualCountB }).map((_, i) => (
                            <Star key={i} className="w-5 h-5 text-sky-500 fill-sky-400" />
                          ))}
                        </div>
                        <div className="mt-2 text-2xl font-extrabold text-slate-800 font-display">
                          {toArabicDigits(curriculum.math.visualCountB)}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 3. Greater/Smaller Number Picking Representation */}
                  {isGreaterOrSmallerPick && (
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
                      <div className="p-3 sm:p-4 rounded-xl bg-white border border-violet-200 text-center min-w-[120px]">
                        <div className="text-xs font-bold text-slate-500 mb-1">المجموعة الأولى</div>
                        <div className="flex items-center justify-center gap-1 min-h-[32px]">
                          {Array.from({ length: curriculum.math.visualCountA }).map((_, i) => (
                            <Star key={i} className="w-5 h-5 text-amber-500 fill-amber-400" />
                          ))}
                        </div>
                        <div className="mt-1 text-xl font-extrabold text-slate-800">
                          {toArabicDigits(curriculum.math.visualCountA)}
                        </div>
                      </div>

                      <span className="text-lg font-bold text-violet-600">مقابل</span>

                      <div className="p-3 sm:p-4 rounded-xl bg-white border border-violet-200 text-center min-w-[120px]">
                        <div className="text-xs font-bold text-slate-500 mb-1">المجموعة الثانية</div>
                        <div className="flex items-center justify-center gap-1 min-h-[32px]">
                          {Array.from({ length: curriculum.math.visualCountB }).map((_, i) => (
                            <Star key={i} className="w-5 h-5 text-sky-500 fill-sky-400" />
                          ))}
                        </div>
                        <div className="mt-1 text-xl font-extrabold text-slate-800">
                          {toArabicDigits(curriculum.math.visualCountB)}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* 4. Addition Representation */}
                  {!isSingleCounting && !isComparisonSymbol && !isGreaterOrSmallerPick && (
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                      <div className="p-3 rounded-xl bg-white border border-violet-200 flex items-center gap-1.5">
                        {Array.from({ length: curriculum.math.visualCountA }).map((_, i) => (
                          <Star key={i} className="w-6 h-6 text-amber-500 fill-amber-400" />
                        ))}
                        <span className="mr-2 px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-xs font-bold">
                          {toArabicDigits(curriculum.math.visualCountA)}
                        </span>
                      </div>
                      <span className="w-8 h-8 rounded-full bg-violet-600 text-white flex items-center justify-center text-lg font-black">
                        +
                      </span>
                      <div className="p-3 rounded-xl bg-white border border-violet-200 flex items-center gap-1.5">
                        {Array.from({ length: curriculum.math.visualCountB }).map((_, i) => (
                          <Star key={i} className="w-6 h-6 text-sky-500 fill-sky-400" />
                        ))}
                        <span className="mr-2 px-2 py-0.5 rounded-md bg-sky-100 text-sky-900 text-xs font-bold">
                          {toArabicDigits(curriculum.math.visualCountB)}
                        </span>
                      </div>
                      <span className="text-xl font-black text-slate-600">= ؟</span>
                    </div>
                  )}
                </div>

                {/* Option Buttons */}
                <div>
                  <div className="text-xs font-bold text-slate-600 mb-2.5">
                    {isComparisonSymbol
                      ? 'اختر رمز المقارنة الصحيح:'
                      : 'اختر الإجابة الصحيحة بالضغط على البطاقة:'}
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    {isComparisonSymbol ? (
                      <>
                        {/* Option 1: > */}
                        <button
                          type="button"
                          disabled={submittingSubject === 'math'}
                          onClick={() => handleMathPick(1)}
                          className="p-4 sm:p-5 rounded-2xl border-2 border-slate-200 hover:border-violet-500 hover:bg-violet-50/50 disabled:opacity-60 disabled:cursor-wait bg-white text-center transition-all cursor-pointer shadow-xs active:scale-95"
                        >
                          <div className="text-4xl sm:text-5xl font-black text-violet-700 font-mono">
                            {'>'}
                          </div>
                          <div className="text-sm sm:text-base font-extrabold text-slate-800 mt-2">
                            أكبر من
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            المجموعة الأولى أكبر
                          </div>
                        </button>

                        {/* Option 2: < */}
                        <button
                          type="button"
                          disabled={submittingSubject === 'math'}
                          onClick={() => handleMathPick(2)}
                          className="p-4 sm:p-5 rounded-2xl border-2 border-slate-200 hover:border-violet-500 hover:bg-violet-50/50 disabled:opacity-60 disabled:cursor-wait bg-white text-center transition-all cursor-pointer shadow-xs active:scale-95"
                        >
                          <div className="text-4xl sm:text-5xl font-black text-violet-700 font-mono">
                            {'<'}
                          </div>
                          <div className="text-sm sm:text-base font-extrabold text-slate-800 mt-2">
                            أصغر من
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            المجموعة الأولى أصغر
                          </div>
                        </button>

                        {/* Option 3: = */}
                        <button
                          type="button"
                          disabled={submittingSubject === 'math'}
                          onClick={() => handleMathPick(3)}
                          className="p-4 sm:p-5 rounded-2xl border-2 border-slate-200 hover:border-violet-500 hover:bg-violet-50/50 disabled:opacity-60 disabled:cursor-wait bg-white text-center transition-all cursor-pointer shadow-xs active:scale-95"
                        >
                          <div className="text-4xl sm:text-5xl font-black text-violet-700 font-mono">
                            {'='}
                          </div>
                          <div className="text-sm sm:text-base font-extrabold text-slate-800 mt-2">
                            يساوي
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            المجموعتان متساويتان
                          </div>
                        </button>
                      </>
                    ) : (
                      curriculum.math.options.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={submittingSubject === 'math'}
                          onClick={() => handleMathPick(opt)}
                          className="p-5 sm:p-6 rounded-2xl border-2 border-slate-200 hover:border-violet-500 hover:bg-violet-50/50 disabled:opacity-60 disabled:cursor-wait bg-white text-center transition-all cursor-pointer shadow-xs active:scale-95"
                        >
                          <div className="text-4xl sm:text-5xl font-black text-violet-700 font-display">
                            {toArabicDigits(opt)}
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-slate-400 mt-1 tabular-nums">
                            {opt}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>

                {submittingSubject === 'math' && (
                  <div className="p-3.5 rounded-xl bg-violet-50 border border-violet-200 text-xs sm:text-sm font-bold text-violet-800 flex items-center justify-center gap-2">
                    <span className="inline-block animate-spin">⏳</span>
                    جارٍ التحقق وحفظ إنجازك في مدينة الأرقام...
                  </div>
                )}

                {submitError && (
                  <div
                    role="alert"
                    className="p-4 rounded-xl border bg-rose-50 border-rose-200 text-rose-800 text-sm font-bold"
                  >
                    {submitError}
                  </div>
                )}

                {mathFeedback && (
                  <div
                    className={`p-4 rounded-xl border text-sm font-bold transition-all ${
                      mathSolved
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-amber-50 border-amber-300 text-amber-800'
                    }`}
                  >
                    {mathFeedback}
                  </div>
                )}

                {dayTasks.math.teacherNote && (
                  <div className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-950 text-xs sm:text-sm space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 font-extrabold text-emerald-800">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquareText className="w-4 h-4 shrink-0" />
                        <span>
                          ملاحظة المعلمة ({getTeacherNoteAuthorLabel(dayTasks.math, student.classroomId, 'math')})
                        </span>
                      </span>
                      {(dayTasks.math.noteUpdatedAt ||
                        dayTasks.math.reviewedAt ||
                        dayTasks.math.updatedAt) && (
                        <span className="text-[11px] font-bold text-emerald-700/80">
                          {formatArabicNoteDateTime(
                            dayTasks.math.noteUpdatedAt ||
                              dayTasks.math.reviewedAt ||
                              dayTasks.math.updatedAt
                          )}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-slate-800">{dayTasks.math.teacherNote}</p>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600">
                  <span>
                    الحالة الحالية: <strong>{getStatusLabel(dayTasks.math.status)}</strong>
                  </span>
                  <span className="text-xs text-slate-500">
                    مدينة الأرقام · المعلمة: {getStaffForAssignment(student.classroomId, 'math')?.name}
                  </span>
                </div>
              </div>
            );
          })()}

          {/* 5. HEROES ARENA (STARS, BADGES, CERTIFICATE) */}
          {buildingId === 'heroes_arena' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-center">
                  <div className="text-3xl font-extrabold text-amber-600 tabular-nums">
                    {toArabicDigits(student.stars)}
                  </div>
                  <div className="text-sm font-bold text-slate-700 mt-1">مجموع النجوم</div>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                  <div className="text-3xl font-extrabold text-emerald-600 tabular-nums">
                    {toArabicDigits(totalApproved)}
                  </div>
                  <div className="text-sm font-bold text-slate-700 mt-1">واجبات معتمدة</div>
                </div>
                <div className="p-4 rounded-xl bg-pink-50 border border-pink-200 text-center">
                  <div className="text-3xl font-extrabold text-pink-600 tabular-nums">
                    {toArabicDigits(student.badges.length)}
                  </div>
                  <div className="text-sm font-bold text-slate-700 mt-1">الأوسمة المفتوحة</div>
                </div>
              </div>

              <div>
                <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
                  <Award className="w-5 h-5 text-amber-500" />
                  أوسمة البطل
                </h3>
                {student.badges.length === 0 ? (
                  <p className="text-sm text-slate-500">
                    أنجز واجباتك في المباني التعليمية لتحصل على أول وسام!
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {student.badges.map((b) => (
                      <div
                        key={b}
                        className="p-3 rounded-xl border border-amber-200 bg-amber-50/50 font-bold text-sm text-slate-800 flex items-center gap-2"
                      >
                        <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                        <span>{b}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Certificate Preview */}
              <div className="p-6 rounded-2xl border-2 border-amber-400 bg-gradient-to-br from-amber-50 to-white text-center space-y-2">
                <div className="text-xs font-bold text-amber-700">
                  شهادة تقدير — أكاديمية الأسطورة العالمية
                </div>
                <div className="text-2xl font-extrabold text-slate-900 font-display">
                  البطل المتميز: {student.name}
                </div>
                <p className="text-sm text-slate-600">
                  {CLASSROOMS[student.classroomId].name} ({CLASSROOMS[student.classroomId].grade}) · حي {CLASSROOMS[student.classroomId].districtName}
                </p>
                <p className="text-xs text-slate-500 pt-2">
                  المشرفة العامة: أ. رقية أحمد · نتعلم، نكتشف، ننجز... ونصنع أسطورتنا!
                </p>
              </div>
            </div>
          )}
          </>
          )}

          {/* 6. LEGEND CASTLE (CHARACTER CUSTOMIZATION + 10-DAY MAP + TELEPORT) */}
          {buildingId === 'castle' && (
            <div className="space-y-6">
              {/* Avatar Customization */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <h3 className="text-base font-bold text-slate-900 font-display">
                  تخصيص شخصية البطل في العالم ثلاثي الأبعاد
                </h3>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAvatar({ ...student.avatar, gender: 'boy' })
                    }
                    className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-sm border-2 cursor-pointer transition-colors ${
                      student.avatar.gender === 'boy'
                        ? 'bg-sky-600 text-white border-sky-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    شخصية ولد
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAvatar({ ...student.avatar, gender: 'girl' })
                    }
                    className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-sm border-2 cursor-pointer transition-colors ${
                      student.avatar.gender === 'girl'
                        ? 'bg-pink-600 text-white border-pink-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    شخصية بنت
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <div className="text-xs font-bold text-slate-600 mb-2">لون الملابس</div>
                    <div className="flex flex-wrap gap-2">
                      {outfitColors.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            onUpdateAvatar({ ...student.avatar, outfitColor: c })
                          }
                          style={{ backgroundColor: c }}
                          aria-label={`لون ملابس ${c}`}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                            student.avatar.outfitColor === c
                              ? 'border-slate-900 scale-110'
                              : 'border-white'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-600 mb-2">لون الشعر</div>
                    <div className="flex flex-wrap gap-2">
                      {hairColors.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            onUpdateAvatar({ ...student.avatar, hairColor: c })
                          }
                          style={{ backgroundColor: c }}
                          aria-label={`لون شعر ${c}`}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                            student.avatar.hairColor === c
                              ? 'border-amber-500 scale-110'
                              : 'border-white'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs font-bold text-slate-600 mb-2">لون الحقيبة</div>
                    <div className="flex flex-wrap gap-2">
                      {backpackColors.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            onUpdateAvatar({ ...student.avatar, backpackColor: c })
                          }
                          style={{ backgroundColor: c }}
                          aria-label={`لون حقيبة ${c}`}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                            student.avatar.backpackColor === c
                              ? 'border-slate-900 scale-110'
                              : 'border-white'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 10-Day Selector */}
              <div>
                <h3 className="text-base font-bold text-slate-900 mb-2 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-amber-600" />
                  اختر يوم المغامرة (١ - ١٠)
                </h3>
                <div className="grid grid-cols-5 gap-2">
                  {TEN_DAY_CURRICULUM.map((d) => {
                    const isDayOpen = isAcademyDayAccessAllowed(d.day, gateProps);
                    return (
                      <button
                        key={d.day}
                        type="button"
                        disabled={!isDayOpen}
                        aria-disabled={!isDayOpen}
                        data-castle-day={d.day}
                        data-day-locked={!isDayOpen ? 'true' : 'false'}
                        onClick={() => {
                          if (!isDayOpen) return;
                          void onSelectDay(d.day);
                        }}
                        className={`py-2 px-2 rounded-xl text-xs font-bold tabular-nums inline-flex items-center justify-center gap-1 ${
                          !isDayOpen
                            ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-75'
                            : student.currentDay === d.day
                            ? 'bg-amber-500 text-white cursor-pointer'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer'
                        }`}
                      >
                        {!isDayOpen && <Lock className="w-3 h-3 shrink-0" />}
                        <span>اليوم {toArabicDigits(d.day)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quick Teleport to 4 Districts & 6 Buildings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-800 mb-2 flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-sky-600" />
                    انتقال سريع للأحياء الأربعة
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {CLASSROOM_LIST.map((cls) => (
                      <button
                        key={cls.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onTeleportToDistrict(cls.id);
                        }}
                        className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer text-right"
                      >
                        {cls.districtName}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-800 mb-2">
                    انتقال سريع للمباني التعليمية
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.values(BUILDINGS)
                      .filter((b) => b.id !== 'castle')
                      .map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            onClose();
                            onTeleportToBuilding(b.id);
                          }}
                          className="p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer text-right truncate"
                        >
                          {b.name}
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
