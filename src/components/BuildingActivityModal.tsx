import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Compass,
  Mic,
  Pause,
  Play,
  Square,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import {
  BUILDINGS,
  CLASSROOMS,
  CLASSROOM_LIST,
  TEN_DAY_CURRICULUM,
  getStaffForAssignment,
  getStatusLabel,
  toArabicDigits,
} from '../data/academyData';
import { audioService, type QuranPlaybackStatus } from '../services/audioService';
import {
  AvatarConfig,
  BuildingId,
  ClassroomId,
  StudentRecord,
  SubjectId,
  TaskStatus,
} from '../types/academy';

interface BuildingActivityModalProps {
  buildingId: BuildingId;
  student: StudentRecord;
  onUpdateAvatar: (avatar: AvatarConfig) => void;
  onCompleteTask: (
    subjectId: SubjectId,
    status: TaskStatus,
    extras?: { recordingDataUrl?: string; score?: number }
  ) => void;
  onTeleportToDistrict: (classroomId: ClassroomId) => void;
  onTeleportToBuilding: (buildingId: BuildingId) => void;
  onSelectDay: (day: number) => void;
  onClose: () => void;
}

export const BuildingActivityModal: React.FC<BuildingActivityModalProps> = ({
  buildingId,
  student,
  onUpdateAvatar,
  onCompleteTask,
  onTeleportToDistrict,
  onTeleportToBuilding,
  onSelectDay,
  onClose,
}) => {
  const building = BUILDINGS[buildingId];
  const dayIndex = student.currentDay;
  const curriculum =
    TEN_DAY_CURRICULUM.find((d) => d.day === dayIndex) || TEN_DAY_CURRICULUM[0];
  const dayTasks = student.days[dayIndex];

  // English Quiz State
  const [englishSolved, setEnglishSolved] = useState(false);
  const [englishFeedback, setEnglishFeedback] = useState('');

  // Math Quiz State
  const [mathSolved, setMathSolved] = useState(false);
  const [mathFeedback, setMathFeedback] = useState('');

  // Noor Al-Bayan State
  const [tappedSyllables, setTappedSyllables] = useState<number[]>([]);

  // Quran Player & Recorder State
  const [isQuranPlaying, setIsQuranPlaying] = useState(false);
  const [activeVerseIdx, setActiveVerseIdx] = useState<number>(-1);
  const [quranStatus, setQuranStatus] = useState<QuranPlaybackStatus>(() =>
    audioService.getQuranStatus()
  );
  const [isRecording, setIsRecording] = useState(false);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(
    dayTasks.quran.recordingDataUrl || null
  );
  const [recorderError, setRecorderError] = useState('');
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const isMountedRef = useRef(true);
  const recordingSessionTokenRef = useRef(0);
  const recorderAbortedRef = useRef(false);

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
    isMountedRef.current = true;
    const unsubscribeQuran = audioService.subscribeQuranStatus((status) => {
      if (isMountedRef.current) {
        setQuranStatus(status);
      }
    });
    return () => {
      isMountedRef.current = false;
      unsubscribeQuran();
      cleanupRecorderResources(true);
      audioService.stopQuran();
      audioService.stopAllSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    audioService.speakArabic(`مرحبًا بك في ${building.name}`);
    return () => {
      cleanupRecorderResources(true);
      audioService.stopQuran();
      audioService.stopAllSpeech();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [building.name]);

  const handleToggleQuran = () => {
    if (isQuranPlaying) {
      audioService.stopQuran();
      setIsQuranPlaying(false);
      setActiveVerseIdx(-1);
    } else {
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
        }
      );
    }
  };

  const pickSupportedAudioMimeType = (): string | undefined => {
    if (typeof MediaRecorder === 'undefined') return undefined;
    if (typeof MediaRecorder.isTypeSupported !== 'function') return undefined;

    const candidates = [
      'audio/mp4;codecs=mp4a.40.2',
      'audio/mp4',
      'audio/aac',
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
    ];
    return candidates.find((type) => {
      try {
        return MediaRecorder.isTypeSupported(type);
      } catch {
        return false;
      }
    });
  };

  const handleStartRecording = async () => {
    if (!isMountedRef.current) return;
    setRecorderError('');
    if (
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setRecorderError('المتصفح لا يدعم التسجيل الصوتي، يمكنك إعلان التسميع مباشرة.');
      return;
    }

    cleanupRecorderResources(true);
    const sessionToken = ++recordingSessionTokenRef.current;

    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Modal closed or another recording request superseded while awaiting mic permission
      if (!isMountedRef.current || recordingSessionTokenRef.current !== sessionToken) {
        stopAndReleaseStream(stream);
        return;
      }

      mediaStreamRef.current = stream;
      recorderAbortedRef.current = false;
      chunksRef.current = [];

      const preferredMimeType = pickSupportedAudioMimeType();
      const mr = preferredMimeType
        ? new MediaRecorder(stream, { mimeType: preferredMimeType })
        : new MediaRecorder(stream);

      mr.ondataavailable = (e) => {
        if (!isMountedRef.current || recorderAbortedRef.current) return;
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      mr.onerror = () => {
        stopAndReleaseStream(stream);
        mediaRecorderRef.current = null;
        chunksRef.current = [];
        if (isMountedRef.current) {
          setIsRecording(false);
          setRecorderError(
            'حدث خطأ أثناء التسجيل الصوتي. يمكنك المحاولة مجددًا أو إرسال الإنجاز للمعلمة مباشرة.'
          );
        }
      };

      mr.onstop = () => {
        stopAndReleaseStream(stream);
        if (mediaRecorderRef.current === mr) {
          mediaRecorderRef.current = null;
        }
        const recordedChunks = chunksRef.current;
        chunksRef.current = [];

        if (!isMountedRef.current || recorderAbortedRef.current) {
          return;
        }

        const realMimeType =
          mr.mimeType ||
          preferredMimeType ||
          recordedChunks[0]?.type ||
          'audio/mp4';
        const blob = new Blob(recordedChunks, { type: realMimeType });
        const reader = new FileReader();
        reader.onloadend = () => {
          if (
            isMountedRef.current &&
            !recorderAbortedRef.current &&
            typeof reader.result === 'string'
          ) {
            setRecordingUrl(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = mr;
      mr.start();
      if (isMountedRef.current) {
        setIsRecording(true);
      }
    } catch {
      stopAndReleaseStream(stream);
      mediaRecorderRef.current = null;
      chunksRef.current = [];
      if (isMountedRef.current) {
        setIsRecording(false);
        setRecorderError(
          'تعذّر الوصول للميكروفون أو بدء التسجيل. تأكد من السماح بالصوت أو أرسل الإنجاز للمعلمة مباشرة.'
        );
      }
    }
  };

  const handleStopRecording = () => {
    recordingSessionTokenRef.current++;
    recorderAbortedRef.current = false;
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

  const handleEnglishPick = (letter: string, word: string) => {
    audioService.speakEnglish(`${letter}. ${word}`);
    if (letter === curriculum.english.letter) {
      setEnglishSolved(true);
      setEnglishFeedback(`أحسنت! ${letter} مثل ${word} (${curriculum.english.arabicMeaning})`);
      audioService.playCelebration();
      onCompleteTask('english', 'auto_approved', { score: 100 });
    } else {
      setEnglishFeedback(`هذه الكلمة هي ${word}، ابحث عن حرف ${curriculum.english.letter}`);
      audioService.playClick();
    }
  };

  const handleMathPick = (num: number) => {
    if (num === curriculum.math.targetNumber) {
      setMathSolved(true);
      setMathFeedback(`ممتاز! الإجابة الصحيحة هي ${toArabicDigits(num)} (${num})`);
      audioService.playCelebration();
      audioService.speakArabic(`أحسنت! الإجابة الصحيحة ${num}`);
      onCompleteTask('math', 'auto_approved', { score: 100 });
    } else {
      setMathFeedback(`حاول مرة أخرى! عدّ النجوم بعناية`);
      audioService.speakArabic('حاول مرة أخرى يا بطل');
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
                <button
                  type="button"
                  onClick={() =>
                    audioService.speakEnglish(
                      `${curriculum.english.letter}. ${curriculum.english.word}`
                    )
                  }
                  className="px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold flex items-center gap-2 cursor-pointer shrink-0"
                >
                  <Volume2 className="w-5 h-5" />
                  استمع للنطق الإنجليزي
                </button>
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
                      onClick={() => handleEnglishPick(opt.letter, opt.word)}
                      className="p-4 rounded-xl border-2 border-slate-200 hover:border-sky-500 bg-white text-center transition-colors cursor-pointer"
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

              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-slate-200">
                <div className="text-sm text-slate-600">
                  الحالة: <strong>{getStatusLabel(dayTasks.noor.status)}</strong>
                  <div className="text-xs text-slate-500 mt-0.5">
                    المعلمة: {getStaffForAssignment(student.classroomId, 'noor')?.name}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audioService.playSuccess();
                    audioService.speakArabic('أحسنت يا بطل! تم إرسال قراءتك إلى المعلمة');
                    onCompleteTask('noor', 'pending_review');
                  }}
                  className="px-5 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5" />
                  أتممت القراءة — أرسل للمعلمة للمراجعة
                </button>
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
                    <div className="text-xs text-teal-300 font-semibold">
                      مشغل القرآن الهادئ · تلاوة الشيخ محمد صديق المنشاوي (جاهز لربط المقاطع الصوتية)
                    </div>
                    <h3 className="text-xl font-bold mt-1 font-display">
                      {curriculum.quran.surahName} ({curriculum.quran.ayahRange})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleQuran}
                    className="px-5 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm flex items-center gap-2 cursor-pointer shrink-0"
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
                </div>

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

              {/* Child Voice Recording Section */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <h4 className="font-bold text-slate-900 text-base">
                  تسجيل تسميع الطفل لإرساله إلى {getStaffForAssignment(student.classroomId, 'quran')?.name}
                </h4>
                <div className="flex flex-wrap items-center gap-3">
                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Mic className="w-4 h-4" />
                      ابدأ تسجيل التسميع
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center gap-2 cursor-pointer"
                    >
                      <Square className="w-4 h-4" />
                      إيقاف وحفظ التسجيل
                    </button>
                  )}

                  {recordingUrl && (
                    <audio controls src={recordingUrl} className="h-10 max-w-full" />
                  )}
                </div>

                {recorderError && (
                  <p className="text-xs text-amber-700 font-medium">{recorderError}</p>
                )}

                <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <span className="text-sm text-slate-600">
                    الحالة: <strong>{getStatusLabel(dayTasks.quran.status)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      audioService.playSuccess();
                      audioService.speakArabic('بارك الله فيك! تم إرسال التسميع إلى المعلمة سارة الحامد');
                      onCompleteTask('quran', 'pending_review', {
                        recordingDataUrl: recordingUrl || undefined,
                      });
                    }}
                    className="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm flex items-center gap-2 cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    إرسال التسميع للمعلمة
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. NUMBERS CITY (MATH) */}
          {buildingId === 'numbers_city' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-violet-50 border border-violet-200">
                <div className="text-xs font-bold text-violet-700 mb-1">
                  مدينة الأرقام — {curriculum.math.title}
                </div>
                <h3 className="text-2xl font-extrabold text-slate-900 font-display mt-1">
                  {curriculum.math.question}
                </h3>

                {/* Visual Stars Grouping */}
                <div className="mt-4 flex flex-wrap items-center gap-4">
                  <div className="p-3 rounded-xl bg-white border border-violet-200 flex items-center gap-1.5">
                    {Array.from({ length: curriculum.math.visualCountA }).map((_, i) => (
                      <Star key={i} className="w-6 h-6 text-amber-500 fill-amber-400" />
                    ))}
                  </div>
                  <span className="text-2xl font-extrabold text-violet-700">+</span>
                  <div className="p-3 rounded-xl bg-white border border-violet-200 flex items-center gap-1.5">
                    {Array.from({ length: curriculum.math.visualCountB }).map((_, i) => (
                      <Star key={i} className="w-6 h-6 text-sky-500 fill-sky-400" />
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {curriculum.math.options.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => handleMathPick(opt)}
                    className="p-5 rounded-xl border-2 border-slate-200 hover:border-violet-500 bg-white text-center transition-colors cursor-pointer"
                  >
                    <div className="text-3xl font-extrabold text-violet-700">
                      {toArabicDigits(opt)}
                    </div>
                    <div className="text-sm font-bold text-slate-500 mt-1 tabular-nums">
                      {opt}
                    </div>
                  </button>
                ))}
              </div>

              {mathFeedback && (
                <div
                  className={`p-4 rounded-xl border text-sm font-bold ${
                    mathSolved
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-800'
                  }`}
                >
                  {mathFeedback}
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 text-sm text-slate-600">
                الحالة الحالية: <strong>{getStatusLabel(dayTasks.math.status)}</strong>
              </div>
            </div>
          )}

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
                  {TEN_DAY_CURRICULUM.map((d) => (
                    <button
                      key={d.day}
                      type="button"
                      onClick={() => onSelectDay(d.day)}
                      className={`py-2 px-2 rounded-xl text-xs font-bold cursor-pointer tabular-nums ${
                        student.currentDay === d.day
                          ? 'bg-amber-500 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      اليوم {toArabicDigits(d.day)}
                    </button>
                  ))}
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
