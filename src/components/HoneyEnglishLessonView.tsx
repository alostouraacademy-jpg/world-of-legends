import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  Lock,
  MessageSquareText,
  PenTool,
  Puzzle,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  formatArabicNoteDateTime,
  getEnglishCurriculumForClassroom,
  getEnglishDayLesson,
  getStaffForAssignment,
  getStatusLabel,
  getTeacherNoteAuthorLabel,
  toArabicDigits,
} from '../data/academyData';
import { getAudioCatalogEntry } from '../data/audioCatalog';
import { audioService } from '../services/audioService';
import type { AutoTaskSubmitResponse } from '../services/apiClient';
import type {
  ClassroomEnglishDayLesson,
  EnglishAutoAnswerPayload,
  HoneyEnglishExerciseSubmission,
  StudentRecord,
} from '../types/academy';
import {
  AcademyDayGateNotice,
  getAcademyDayAccessMode,
  isAcademyDayAccessAllowed,
  type AcademyDayGateProps,
} from './AcademyDayGate';
import { CaseDragMatchExercise } from './CaseDragMatchExercise';
import { LetterTracingCanvas } from './LetterTracingCanvas';

export type HoneyLessonStage = 'learn' | 'trace' | 'exercises';

export interface HoneyEnglishLessonViewProps extends AcademyDayGateProps {
  student: StudentRecord;
  onSelectDay: (day: number) => void | Promise<void>;
  onSubmitAutoTask: (
    subjectId: 'english' | 'math',
    answer: EnglishAutoAnswerPayload | { number: number },
    dayOverride?: number
  ) => Promise<AutoTaskSubmitResponse>;
  onClose: () => void;
}

/**
 * Resolves the mandatory Capital + Small letter pair for a day's tracing practice.
 * - Days 1-7: the lesson's target letter (A/a .. G/g)
 * - Days 8-10 (Reviews): the day's focus review letter within A-G
 */
export function getMandatoryTracePairForDay(lesson: ClassroomEnglishDayLesson): {
  capital: string;
  small: string;
  word: string;
  arabicMeaning: string;
} {
  if (lesson.targetItem) {
    return {
      capital: lesson.targetItem.letter,
      small: lesson.targetItem.lowercase,
      word: lesson.targetItem.word,
      arabicMeaning: lesson.targetItem.arabicMeaning,
    };
  }
  const caseExercise = lesson.exercises.find((e) => e.kind === 'distinguish_case');
  const focusItem =
    lesson.activeItems.find((i) => i.letter === caseExercise?.targetLetter) ??
    lesson.activeItems[0];
  return {
    capital: focusItem.letter,
    small: focusItem.lowercase,
    word: focusItem.word,
    arabicMeaning: focusItem.arabicMeaning,
  };
}

export const HoneyEnglishLessonView: React.FC<HoneyEnglishLessonViewProps> = ({
  student,
  academySettings,
  academySettingsLoaded,
  academySettingsError,
  onRetryAcademySettings,
  isSupervisorPreview,
  onSelectDay,
  onSubmitAutoTask,
  onClose,
}) => {
  const gateProps: AcademyDayGateProps = {
    academySettings,
    academySettingsLoaded,
    academySettingsError,
    onRetryAcademySettings,
    isSupervisorPreview,
  };
  const gateMode = getAcademyDayAccessMode(gateProps);
  const honeyCurriculum = getEnglishCurriculumForClassroom('honey');
  const dayIndex = Math.max(
    1,
    Math.min(honeyCurriculum.totalDays, Math.round(student.currentDay || 1))
  );
  const isDayAllowed = isAcademyDayAccessAllowed(dayIndex, gateProps);
  const lesson = getEnglishDayLesson('honey', dayIndex);
  const dayTasks = student.days[dayIndex] || student.days[1];
  const englishTask = dayTasks?.english ?? { status: 'not_started' };
  const teacher = getStaffForAssignment('honey', 'english');

  const tracePair = getMandatoryTracePairForDay(lesson);

  const [stage, setStage] = useState<HoneyLessonStage>('learn');
  const [capitalTraced, setCapitalTraced] = useState(false);
  const [smallTraced, setSmallTraced] = useState(false);
  const [activeReviewTraceLetter, setActiveReviewTraceLetter] = useState<string>(
    tracePair.capital
  );

  // Audio feedback message — strictly NO browser voice synthesis or synthetic fallback
  const [audioNotice, setAudioNotice] = useState<string>('');

  // Exercise answers state
  const [selectedCaseChar, setSelectedCaseChar] = useState<string>('');
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [selectedWord, setSelectedWord] = useState<string>('');

  // Server submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [serverResult, setServerResult] = useState<AutoTaskSubmitResponse | null>(
    null
  );

  const tracingComplete = capitalTraced && smallTraced;
  const isAlreadyApproved =
    englishTask.status === 'auto_approved' ||
    englishTask.status === 'teacher_approved';

  // Reset per-day interactive progress when switching days
  useEffect(() => {
    setStage('learn');
    setCapitalTraced(false);
    setSmallTraced(false);
    setActiveReviewTraceLetter(tracePair.capital);
    setAudioNotice('');
    setSelectedCaseChar('');
    setMatchedPairs({});
    setSelectedWord('');
    setSubmitError('');
    setServerResult(null);
  }, [dayIndex, tracePair.capital]);

  const hasPlayedEnglishIntroRef = useRef(false);
  const hasPlayedEnglishExploreRef = useRef(false);

  // Stop residual audio on unmount
  useEffect(() => {
    return () => {
      audioService.stopAllSpeech();
    };
  }, []);

  // Play recorded English intro + explore encouragement sequentially on entering learn stage once
  useEffect(() => {
    if (stage !== 'learn') return;
    if (!hasPlayedEnglishIntroRef.current) {
      hasPlayedEnglishIntroRef.current = true;
      audioService.playCatalogClip('english_intro', {
        dedupeWindowMs: 2500,
      });
    }
    if (!hasPlayedEnglishExploreRef.current) {
      hasPlayedEnglishExploreRef.current = true;
      audioService.playCatalogClip('english_explore', {
        dedupeWindowMs: 2500,
      });
    }
  }, [stage]);

  const handlePlayPuckAudioSlot = (audioKey: string, slotLabelAr: string) => {
    const entry = getAudioCatalogEntry(audioKey);
    if (!entry || entry.availability !== 'available') {
      setAudioNotice(
        `${slotLabelAr}: الصوت غير متاح حاليًا — سيتم ربط تسجيل Puck الأصلي في هذه الخانة لاحقًا.`
      );
      return;
    }

    setAudioNotice('');
    let receivedError = false;
    const res = audioService.playCatalogClip(audioKey, {
      mode: 'replace',
      onError: (msg) => {
        receivedError = true;
        setAudioNotice(
          `${slotLabelAr}: ${msg || 'تعذّر تشغيل التسجيل الصوتي حاليًا، يرجى المحاولة مجددًا.'}`
        );
      },
    });

    if (!res.played && !receivedError) {
      setAudioNotice(
        res.mode === 'muted'
          ? `${slotLabelAr}: الصوت مكتوم حاليًا — يرجى إلغاء الكتم للاستماع.`
          : `${slotLabelAr}: تعذّر بدء تشغيل الصوت حاليًا، يرجى المحاولة مجددًا.`
      );
    }
  };

  const renderAudioSlotButton = (
    audioKey: string,
    buttonLabel: string,
    slotLabelAr: string,
    testId: string
  ) => {
    const entry = getAudioCatalogEntry(audioKey);
    const isAvailable = Boolean(entry && entry.availability === 'available');

    return (
      <button
        type="button"
        data-testid={testId}
        data-audio-key={audioKey}
        data-audio-available={isAvailable ? 'true' : 'false'}
        onClick={() => handlePlayPuckAudioSlot(audioKey, slotLabelAr)}
        className={`min-h-[54px] w-full px-5 py-3 rounded-2xl border-2 font-extrabold text-sm sm:text-base flex items-center justify-between gap-3 transition-colors cursor-pointer ${
          isAvailable
            ? 'bg-[#78350F] hover:bg-[#5C2D0C] border-[#78350F] text-amber-50'
            : 'bg-amber-50/70 hover:bg-amber-100/80 border-amber-300 text-[#4E2609]'
        }`}
      >
        <span className="flex items-center gap-2.5">
          {isAvailable ? (
            <Volume2 className="w-5 h-5 text-amber-300 shrink-0" />
          ) : (
            <VolumeX className="w-5 h-5 text-amber-700 shrink-0" />
          )}
          <span>{buttonLabel}</span>
        </span>
        <span className="text-xs font-bold text-amber-800/80">
          {isAvailable ? 'تشغيل الصوت' : 'غير متاح حاليًا'}
        </span>
      </button>
    );
  };

  const distinguishExercise = lesson.exercises.find(
    (e) => e.kind === 'distinguish_case'
  );
  const matchExercise = lesson.exercises.find(
    (e) => e.kind === 'match_uppercase_lowercase'
  );
  const pickWordExercise = lesson.exercises.find(
    (e) => e.kind === 'pick_word_by_letter'
  );

  // Day 1 has only A/a, so offer an interactive warm-up match while Days 2-10 submit matchExercise to server
  const dragPairsForUi = matchExercise?.matchPairs ?? [
    { uppercase: tracePair.capital, lowercase: tracePair.small },
  ];

  const isDragCompleted = dragPairsForUi.every(
    (p) => matchedPairs[p.uppercase] === p.lowercase
  );
  const isExercisesReadyToSubmit =
    (!distinguishExercise || Boolean(selectedCaseChar)) &&
    (!matchExercise || isDragCompleted) &&
    (!pickWordExercise || Boolean(selectedWord));

  const handleStageSelect = (nextStage: HoneyLessonStage) => {
    if (nextStage === 'exercises' && !tracingComplete) {
      return;
    }
    setStage(nextStage);
  };

  const handleSubmitLesson = async () => {
    if (isSubmitting || !tracingComplete || !isExercisesReadyToSubmit) return;
    setSubmitError('');
    setServerResult(null);

    const exercises: HoneyEnglishExerciseSubmission[] = [];

    for (const ex of lesson.exercises) {
      if (ex.kind === 'match_uppercase_lowercase') {
        exercises.push({
          id: ex.id,
          kind: 'match_uppercase_lowercase',
          pairs: (ex.matchPairs ?? []).map((p) => ({
            uppercase: p.uppercase,
            lowercase: matchedPairs[p.uppercase] ?? '',
          })),
        });
      } else if (ex.kind === 'pick_word_by_letter') {
        exercises.push({
          id: ex.id,
          kind: 'pick_word_by_letter',
          targetLetter: ex.targetLetter,
          selectedWord,
        });
      } else if (ex.kind === 'distinguish_case') {
        exercises.push({
          id: ex.id,
          kind: 'distinguish_case',
          targetLetter: ex.targetLetter,
          expectedCase: ex.expectedCase ?? 'small',
          selectedChar: selectedCaseChar,
        });
      }
    }

    setIsSubmitting(true);
    try {
      const res = await onSubmitAutoTask(
        'english',
        {
          mode: 'honey_kg1_v1',
          exercises,
        },
        dayIndex
      );
      const isServerApproved =
        res.approved === true &&
        (res.status === 'auto_approved' || res.status === 'teacher_approved');
      setServerResult(res);
      audioService.playCatalogClip(
        isServerApproved ? 'complete_activity' : 'try_again',
        isServerApproved ? undefined : { dedupeWindowMs: 2500 }
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر التحقق من الإجابات لدى الخادم، يرجى المحاولة مرة أخرى.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Current trace item for review days when child explores additional letters in scope
  const activeReviewTraceItem =
    lesson.activeItems.find((i) => i.letter === activeReviewTraceLetter) ??
    lesson.activeItems[0];

  const isMandatoryPairSelectedOnReview =
    !lesson.isReviewDay || activeReviewTraceItem?.letter === tracePair.capital;

  return (
    <div
      className="fixed inset-0 z-40 bg-[#FFFDF7] text-slate-900 overflow-y-auto"
      data-testid="honey-english-lesson-view"
    >
      {/* Top Honey Header */}
      <header className="sticky top-0 z-30 bg-[#4E2609] text-amber-50 border-b border-amber-800/70 shadow-sm">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer shrink-0"
          >
            <ArrowRight className="w-4 h-4 shrink-0" />
            <span>العودة لفصل العسل</span>
          </button>

          <div className="min-w-0 text-center">
            <h1 className="text-sm sm:text-lg font-extrabold font-display truncate">
              اللغة الإنجليزية — فصل العسل KG1
            </h1>
          </div>

          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold tabular-nums shrink-0">
            <Star className="w-4 h-4 text-amber-300 fill-amber-300 shrink-0" />
            <span>{toArabicDigits(student.stars)}</span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
        {/* 10-Day Honey Selector Strip (Strictly A-G + Reviews, ZERO H/I/J) */}
        <section
          aria-label="أيام منهج العسل"
          className="bg-white rounded-3xl p-4 border border-amber-200 shadow-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="font-extrabold text-[#4E2609]">
              خطة فصل العسل (٧ حروف A–G + ٣ مراجعات)
            </span>
            <span className="font-bold text-amber-800">
              الحالة: {getStatusLabel(englishTask.status)}
              {teacher ? ` · ${teacher.name}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {Array.from({ length: honeyCurriculum.totalDays }, (_, i) => i + 1).map(
              (d) => {
                const dayLesson = getEnglishDayLesson('honey', d);
                const isLocked = !isAcademyDayAccessAllowed(d, gateProps);
                const isSelected = !isLocked && d === dayIndex;
                const dStatus = student.days[d]?.english?.status;
                const done =
                  dStatus === 'auto_approved' || dStatus === 'teacher_approved';
                const label = dayLesson.isReviewDay
                  ? `مراجعة ${toArabicDigits(d)}`
                  : `${dayLesson.targetItem?.letter}/${dayLesson.targetItem?.lowercase}`;

                return (
                  <button
                    key={d}
                    type="button"
                    data-honey-day={d}
                    data-day-locked={isLocked ? 'true' : 'false'}
                    disabled={isLocked}
                    aria-disabled={isLocked}
                    onClick={() => {
                      if (isLocked) return;
                      void onSelectDay(d);
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-2xl border text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors tabular-nums inline-flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-[#78350F] text-amber-50 border-[#78350F] cursor-pointer'
                        : isLocked
                        ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                        : done
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100 cursor-pointer'
                        : 'bg-amber-50/60 border-amber-200 text-[#4E2609] hover:bg-amber-100 cursor-pointer'
                    }`}
                  >
                    {isLocked && <Lock className="w-3.5 h-3.5 shrink-0" />}
                    <span>
                      اليوم {toArabicDigits(d)}: {label}
                      {done ? ' ✓' : ''}
                    </span>
                  </button>
                );
              }
            )}
          </div>
        </section>

        {!isDayAllowed ? (
          <AcademyDayGateNotice
            mode={gateMode}
            day={dayIndex}
            subjectLabelAr="اللغة الإنجليزية — فصل العسل"
            errorMessage={academySettingsError}
            onRetry={onRetryAcademySettings}
            onClose={onClose}
          />
        ) : (
        <>
        {/* Hero Lesson Banner */}
        <section className="rounded-3xl p-5 sm:p-7 bg-gradient-to-br from-[#5C2D0C] via-[#78350F] to-[#B45309] text-white border border-amber-400/40 shadow-md space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold text-amber-100">
            <span>
              {lesson.isReviewDay
                ? `تحدي المراجعة · اليوم ${toArabicDigits(dayIndex)}`
                : `درس جديد · اليوم ${toArabicDigits(dayIndex)} من ٧`}
            </span>
            <span aria-hidden="true">·</span>
            <span>فصل العسل KG1</span>
          </div>
          <div className="space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold font-display leading-snug">
              {lesson.titleAr}
            </h2>
            <p className="text-sm sm:text-base text-amber-100">{lesson.subtitleAr}</p>
          </div>
        </section>

        {englishTask.teacherNote && (
          <section
            data-testid="honey-english-teacher-note"
            aria-label="ملاحظة المعلمة"
            className="rounded-3xl p-4 sm:p-5 bg-emerald-50/90 border-2 border-emerald-200 text-emerald-950 space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-extrabold">
              <span className="inline-flex items-center gap-2 text-emerald-900">
                <MessageSquareText className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>ملاحظة المعلمة ({getTeacherNoteAuthorLabel(englishTask, 'honey', 'english')})</span>
              </span>
              {(englishTask.noteUpdatedAt || englishTask.reviewedAt || englishTask.updatedAt) && (
                <span className="text-xs font-bold text-emerald-800/80">
                  {formatArabicNoteDateTime(
                    englishTask.noteUpdatedAt || englishTask.reviewedAt || englishTask.updatedAt
                  )}
                </span>
              )}
            </div>
            <p className="text-sm sm:text-base font-semibold leading-relaxed text-slate-900">
              {englishTask.teacherNote}
            </p>
          </section>
        )}

        {/* 3-Step Interactive Progress Navigation */}
        <nav
          aria-label="مراحل الدرس"
          className="grid grid-cols-3 gap-2 sm:gap-3 bg-amber-100/70 p-1.5 rounded-2xl border border-amber-200"
        >
          <button
            type="button"
            onClick={() => handleStageSelect('learn')}
            className={`min-h-[48px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              stage === 'learn'
                ? 'bg-white text-[#4E2609] shadow-xs'
                : 'text-[#78350F] hover:bg-white/60'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>١. الحرف والكلمة</span>
          </button>

          <button
            type="button"
            onClick={() => handleStageSelect('trace')}
            className={`min-h-[48px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              stage === 'trace'
                ? 'bg-white text-[#4E2609] shadow-xs'
                : tracingComplete
                ? 'text-emerald-800 hover:bg-white/60'
                : 'text-[#78350F] hover:bg-white/60'
            }`}
          >
            <PenTool className="w-4 h-4 shrink-0" />
            <span>
              ٢. الكتابة {tracingComplete ? '✓' : ''}
            </span>
          </button>

          <button
            type="button"
            disabled={!tracingComplete}
            data-testid="tab-exercises"
            onClick={() => handleStageSelect('exercises')}
            className={`min-h-[48px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
              !tracingComplete
                ? 'text-slate-400 cursor-not-allowed opacity-70'
                : stage === 'exercises'
                ? 'bg-white text-[#4E2609] shadow-xs cursor-pointer'
                : 'text-[#78350F] hover:bg-white/60 cursor-pointer'
            }`}
          >
            {tracingComplete ? (
              <Puzzle className="w-4 h-4 shrink-0" />
            ) : (
              <Lock className="w-4 h-4 shrink-0" />
            )}
            <span>٣. التمارين</span>
          </button>
        </nav>

        {/* STAGE 1: LEARN LETTER & WORD OR REVIEW SCOPE */}
        {stage === 'learn' && (
          <section className="bg-white rounded-3xl p-5 sm:p-8 border border-amber-200 shadow-xs space-y-6">
            {lesson.targetItem ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  {/* Capital + Small Display + Word */}
                  <div className="space-y-5 text-center md:text-right">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-5 rounded-3xl bg-amber-50 border-2 border-amber-300 text-center">
                        <div className="text-xs font-extrabold text-amber-800 mb-1">
                          الحرف الكبير (Capital)
                        </div>
                        <div
                          data-testid="display-capital-letter"
                          className="text-6xl sm:text-7xl font-extrabold text-[#4E2609] leading-none"
                        >
                          {lesson.targetItem.letter}
                        </div>
                      </div>

                      <div className="p-5 rounded-3xl bg-amber-50 border-2 border-amber-300 text-center">
                        <div className="text-xs font-extrabold text-amber-800 mb-1">
                          الحرف الصغير (Small)
                        </div>
                        <div
                          data-testid="display-small-letter"
                          className="text-6xl sm:text-7xl font-extrabold text-[#78350F] leading-none"
                        >
                          {lesson.targetItem.lowercase}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div
                        data-testid="display-word"
                        className="text-3xl sm:text-4xl font-extrabold text-slate-900"
                      >
                        {lesson.targetItem.word}
                      </div>
                      <div className="text-base sm:text-lg font-bold text-amber-800">
                        المعنى بالعربية: {lesson.targetItem.arabicMeaning}
                      </div>
                    </div>
                  </div>

                  {/* Approved Word Educational Image */}
                  <div className="flex flex-col items-center justify-center p-6 rounded-3xl bg-[#FFFDF7] border border-amber-200">
                    <img
                      src={lesson.targetItem.imageUrl}
                      alt={lesson.targetItem.imageAlt}
                      className="w-44 h-44 sm:w-52 sm:h-52 object-contain"
                    />
                  </div>
                </div>

                {/* Two Independent Puck Audio Slot Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {renderAudioSlotButton(
                    lesson.audioKeys.letterAudioKey,
                    `استمع لصوت الحرف (${lesson.targetItem.letter})`,
                    'صوت الحرف',
                    'btn-letter-audio'
                  )}
                  {renderAudioSlotButton(
                    lesson.audioKeys.wordAudioKey,
                    `استمع لصوت الكلمة (${lesson.targetItem.word})`,
                    'صوت الكلمة',
                    'btn-word-audio'
                  )}
                </div>

                {/* Cumulative context from Lesson 2 onward */}
                {lesson.previousItems.length > 0 && (
                  <div className="pt-4 border-t border-amber-100 space-y-2">
                    <div className="text-xs sm:text-sm font-extrabold text-[#78350F]">
                      حروف تعلمناها سابقًا وتدخل معنا في تدريبات اليوم:
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-sm font-bold text-[#4E2609]">
                      {lesson.previousItems.map((prev, idx) => (
                        <React.Fragment key={prev.letter}>
                          {idx > 0 && (
                            <span aria-hidden="true" className="text-amber-400">
                              ·
                            </span>
                          )}
                          <span>
                            {prev.letter}/{prev.lowercase} ({prev.word})
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              /* Days 8-10 Review Overview */
              <div className="space-y-6">
                <div className="space-y-1">
                  <h3 className="text-xl font-extrabold text-[#4E2609]">
                    حروف وكلمات هذه المراجعة (ضمن A–G فقط)
                  </h3>
                  <p className="text-sm text-slate-600">
                    تذكّر أشكال الحروف الكبيرة والصغيرة وصورها قبل الانتقال إلى لوحة الكتابة والتحديات:
                  </p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                  {lesson.activeItems.map((item) => (
                    <div
                      key={item.letter}
                      className="p-4 rounded-2xl border border-amber-200 bg-[#FFFDF7] flex flex-col items-center text-center gap-2"
                    >
                      <img
                        src={item.imageUrl}
                        alt={item.imageAlt}
                        className="w-20 h-20 object-contain"
                      />
                      <div className="text-2xl font-extrabold text-[#4E2609]">
                        {item.letter} / {item.lowercase}
                      </div>
                      <div className="text-sm font-bold text-slate-800">{item.word}</div>
                      <div className="text-xs font-semibold text-amber-800">
                        {item.arabicMeaning}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {renderAudioSlotButton(
                    lesson.audioKeys.letterAudioKey,
                    'استمع لمراجعة أصوات الحروف',
                    'صوت مراجعة الحروف',
                    'btn-letter-audio'
                  )}
                  {renderAudioSlotButton(
                    lesson.audioKeys.wordAudioKey,
                    'استمع لمراجعة نطق الكلمات',
                    'صوت مراجعة الكلمات',
                    'btn-word-audio'
                  )}
                </div>
              </div>
            )}

            {audioNotice && (
              <div
                role="status"
                className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-[#78350F] text-sm font-bold"
              >
                {audioNotice}
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                data-testid="btn-go-to-trace"
                onClick={() => setStage('trace')}
                className="min-h-[52px] w-full sm:w-auto px-7 py-3 rounded-2xl bg-[#78350F] hover:bg-[#5C2D0C] text-amber-50 font-extrabold text-base flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <span>التالي: تدريب الكتابة والتتبع</span>
                <ChevronLeft className="w-5 h-5 shrink-0" />
              </button>
            </div>
          </section>
        )}

        {/* STAGE 2: MANDATORY LETTER TRACING (CAPITAL FIRST, THEN SMALL) */}
        {stage === 'trace' && (
          <section className="bg-white rounded-3xl p-5 sm:p-8 border border-amber-200 shadow-xs space-y-6">
            <div className="space-y-1">
              <h3 className="text-xl font-extrabold text-[#4E2609]">
                تدريب الكتابة الإجباري
              </h3>
              <p className="text-sm text-slate-600">
                تتبّع الحرف الكبير ({tracePair.capital}) بإصبعك أولًا، ثم تتبّع الحرف الصغير (
                {tracePair.small}) لفتح التمارين التفاعلية.
              </p>
            </div>

            {lesson.isReviewDay && lesson.activeItems.length > 1 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-[#78350F]">
                  الحرف المطلوب إتمام تتبعه للمتابعة ({tracePair.capital}/{tracePair.small}) — ويمكنك التدرب على بقية حروف المراجعة أيضًا:
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {lesson.activeItems.map((item) => (
                    <button
                      key={item.letter}
                      type="button"
                      onClick={() => setActiveReviewTraceLetter(item.letter)}
                      className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-extrabold cursor-pointer ${
                        activeReviewTraceLetter === item.letter
                          ? 'bg-[#78350F] text-white border-[#78350F]'
                          : 'bg-amber-50 border-amber-200 text-[#4E2609] hover:bg-amber-100'
                      }`}
                    >
                      {item.letter}/{item.lowercase}
                      {item.letter === tracePair.capital ? ' (مطلوب)' : ''}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
              {/* Step 2A: Capital Letter */}
              <div className="p-4 sm:p-5 rounded-3xl border border-amber-200 bg-[#FFFDF7]">
                <LetterTracingCanvas
                  targetChar={
                    isMandatoryPairSelectedOnReview
                      ? tracePair.capital
                      : activeReviewTraceItem.letter
                  }
                  labelAr={`أولًا: تتبّع الحرف الكبير (${
                    isMandatoryPairSelectedOnReview
                      ? tracePair.capital
                      : activeReviewTraceItem.letter
                  })`}
                  completed={
                    isMandatoryPairSelectedOnReview ? capitalTraced : false
                  }
                  onPassed={(ch) => {
                    if (ch === tracePair.capital) {
                      setCapitalTraced(true);
                    }
                    audioService.playCatalogClip('activity_success');
                  }}
                />
              </div>

              {/* Step 2B: Small Letter (Locked until Capital passes) */}
              <div className="p-4 sm:p-5 rounded-3xl border border-amber-200 bg-[#FFFDF7]">
                {isMandatoryPairSelectedOnReview && !capitalTraced ? (
                  <div className="min-h-[320px] flex flex-col items-center justify-center text-center gap-3 p-6">
                    <div className="w-14 h-14 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center">
                      <Lock className="w-7 h-7" />
                    </div>
                    <div className="text-base font-extrabold text-[#4E2609]">
                      ثانيًا: تتبّع الحرف الصغير ({tracePair.small})
                    </div>
                    <p className="text-sm text-slate-600 max-w-xs">
                      أكمل تتبّع الحرف الكبير ({tracePair.capital}) بنجاح أولًا لتُفتح لك لوحة الحرف الصغير.
                    </p>
                  </div>
                ) : (
                  <LetterTracingCanvas
                    targetChar={
                      isMandatoryPairSelectedOnReview
                        ? tracePair.small
                        : activeReviewTraceItem.lowercase
                    }
                    labelAr={`ثانيًا: تتبّع الحرف الصغير (${
                      isMandatoryPairSelectedOnReview
                        ? tracePair.small
                        : activeReviewTraceItem.lowercase
                    })`}
                    completed={
                      isMandatoryPairSelectedOnReview ? smallTraced : false
                    }
                    onPassed={(ch) => {
                      if (ch === tracePair.small) {
                        setSmallTraced(true);
                      }
                      audioService.playCatalogClip('activity_success');
                    }}
                  />
                )}
              </div>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStage('learn')}
                className="min-h-[48px] w-full sm:w-auto px-5 py-2.5 rounded-2xl border border-amber-300 bg-white hover:bg-amber-50 text-[#4E2609] font-bold text-sm cursor-pointer"
              >
                رجوع إلى عرض الحرف
              </button>

              <button
                type="button"
                disabled={!tracingComplete}
                data-testid="btn-go-to-exercises"
                onClick={() => setStage('exercises')}
                className="min-h-[52px] w-full sm:w-auto px-7 py-3 rounded-2xl bg-[#78350F] hover:bg-[#5C2D0C] disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-amber-50 font-extrabold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                {tracingComplete ? (
                  <>
                    <span>التالي: التمارين التفاعلية</span>
                    <ChevronLeft className="w-5 h-5 shrink-0" />
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>أكمل تتبع الحرفين لفتح التمارين</span>
                  </>
                )}
              </button>
            </div>
          </section>
        )}

        {/* STAGE 3: INTERACTIVE EXERCISES (UNLOCKED ONLY AFTER TRACING) */}
        {stage === 'exercises' && tracingComplete && (
          <div className="space-y-6">
            {isAlreadyApproved && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <span>
                  هذا الدرس مكتمل ومعتمد مسبقًا — يمكنك التدرب مجددًا بحرية دون تكرار النجوم.
                </span>
              </div>
            )}

            {/* Exercise 1: Listen & Choose / Distinguish Capital vs Small */}
            {distinguishExercise && (
              <section className="bg-white rounded-3xl p-5 sm:p-7 border border-amber-200 shadow-xs space-y-5">
                <div className="space-y-1">
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#4E2609]">
                    التمرين ١: اسمع واختر الحرف الصحيح
                  </h3>
                  <p className="text-sm sm:text-base font-bold text-slate-800">
                    {distinguishExercise.promptAr}
                  </p>
                </div>

                {renderAudioSlotButton(
                  lesson.audioKeys.letterAudioKey,
                  `استمع لصوت الحرف (${distinguishExercise.targetLetter})`,
                  'صوت الحرف للتمرين',
                  'btn-exercise-letter-audio'
                )}

                {audioNotice && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-[#78350F] text-xs sm:text-sm font-bold">
                    {audioNotice}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(distinguishExercise.caseChoices ?? []).map((ch) => {
                    const selected = selectedCaseChar === ch;
                    return (
                      <button
                        key={ch}
                        type="button"
                        data-choice-char={ch}
                        onClick={() => {
                          setSelectedCaseChar(ch);
                          const expectedChar =
                            distinguishExercise.correctChar ??
                            (distinguishExercise.expectedCase === 'capital'
                              ? distinguishExercise.targetLetter.toUpperCase()
                              : distinguishExercise.targetLetter.toLowerCase());
                          const isCorrectCase = ch === expectedChar;
                          audioService.playCatalogClip(
                            isCorrectCase ? 'activity_success' : 'try_again',
                            isCorrectCase ? undefined : { dedupeWindowMs: 2500 }
                          );
                        }}
                        className={`min-h-[76px] p-4 rounded-2xl border-2 text-3xl font-extrabold transition-all cursor-pointer ${
                          selected
                            ? 'border-[#78350F] bg-amber-200 text-[#451A03] shadow-sm scale-[1.02]'
                            : 'border-amber-200 bg-[#FFFDF7] hover:border-amber-500 text-[#4E2609]'
                        }`}
                      >
                        {ch}
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Exercise 2: Touch Drag & Drop Capital to Small Matching */}
            <section className="bg-white rounded-3xl p-5 sm:p-7 border border-amber-200 shadow-xs space-y-4">
              <div className="space-y-1">
                <h3 className="text-lg sm:text-xl font-extrabold text-[#4E2609]">
                  التمرين ٢: طابق الحرف الكبير بالصغير
                </h3>
                <p className="text-sm text-slate-600">
                  {matchExercise
                    ? matchExercise.promptAr
                    : `تدريب تفاعلي: طابق الحرف الكبير (${tracePair.capital}) مع الصغير (${tracePair.small})`}
                </p>
              </div>

              <CaseDragMatchExercise
                pairs={dragPairsForUi}
                matchedPairs={matchedPairs}
                onMatchSuccess={(upper, lower) => {
                  setMatchedPairs((prev) => ({
                    ...prev,
                    [upper]: lower,
                  }));
                  audioService.playCatalogClip('activity_success');
                }}
                onMatchError={() =>
                  audioService.playCatalogClip('try_again', {
                    dedupeWindowMs: 2500,
                  })
                }
                onResetMatches={() => setMatchedPairs({})}
              />
            </section>

            {/* Exercise 3: Choose the Picture */}
            {pickWordExercise && (
              <section className="bg-white rounded-3xl p-5 sm:p-7 border border-amber-200 shadow-xs space-y-5">
                <div className="space-y-1">
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#4E2609]">
                    التمرين ٣: اختر الصورة المناسبة
                  </h3>
                  <p className="text-sm sm:text-base font-bold text-slate-800">
                    {pickWordExercise.promptAr}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {(pickWordExercise.wordOptions ?? []).map((opt) => {
                    const selected = selectedWord === opt.word;
                    return (
                      <button
                        key={opt.word}
                        type="button"
                        data-choice-word={opt.word}
                        onClick={() => {
                          setSelectedWord(opt.word);
                          const isCorrectWord =
                            opt.word === pickWordExercise.correctWord;
                          audioService.playCatalogClip(
                            isCorrectWord ? 'activity_success' : 'try_again',
                            isCorrectWord ? undefined : { dedupeWindowMs: 2500 }
                          );
                        }}
                        className={`p-4 rounded-3xl border-2 text-center flex flex-col items-center gap-3 transition-all cursor-pointer ${
                          selected
                            ? 'border-[#78350F] bg-amber-100 shadow-sm scale-[1.01]'
                            : 'border-amber-200 bg-[#FFFDF7] hover:border-amber-500'
                        }`}
                      >
                        {opt.imageUrl && (
                          <img
                            src={opt.imageUrl}
                            alt={opt.word}
                            className="w-28 h-28 object-contain"
                          />
                        )}
                        <div>
                          <div className="text-xl font-extrabold text-slate-900">
                            {opt.word}
                          </div>
                          <div className="text-xs font-bold text-amber-800 mt-0.5">
                            {opt.arabicMeaning}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Submit & Server Verification Feedback */}
            <section className="bg-white rounded-3xl p-5 sm:p-7 border border-amber-200 shadow-xs space-y-4">
              {submitError && (
                <div
                  role="alert"
                  className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold"
                >
                  {submitError}
                </div>
              )}

              {serverResult && (() => {
                const isServerApproved =
                  serverResult.approved === true &&
                  (serverResult.status === 'auto_approved' ||
                    serverResult.status === 'teacher_approved');
                return (
                  <div
                    role="status"
                    className={`p-4 rounded-2xl border text-sm font-extrabold flex items-start gap-2.5 ${
                      isServerApproved
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50 border-amber-300 text-[#78350F]'
                    }`}
                  >
                    <Sparkles className="w-5 h-5 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div>
                        {serverResult.feedback}
                        {isServerApproved
                          ? serverResult.starsAwarded > 0
                            ? ` (+${toArabicDigits(serverResult.starsAwarded)} نجوم)`
                            : ' (مكتمل مسبقًا — دون تكرار النجوم)'
                          : ''}
                      </div>
                      {!isServerApproved && (
                        <div className="text-xs font-bold text-[#78350F]/90">
                          {isAlreadyApproved
                            ? 'لم تُحفظ هذه المحاولة الجديدة لأن بعض الإجابات غير صحيحة. حالتك السابقة المعتمدة ما زالت محفوظة.'
                            : 'لم يُعتمد الدرس ولم تُحفظ النجوم بعد — حالة اليوم ما زالت «لم يبدأ». راجع الإجابات ثم أعد الإرسال.'}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStage('trace')}
                  className="min-h-[48px] w-full sm:w-auto px-5 py-2.5 rounded-2xl border border-amber-300 bg-white hover:bg-amber-50 text-[#4E2609] font-bold text-sm cursor-pointer"
                >
                  رجوع إلى لوحة الكتابة
                </button>

                <button
                  type="button"
                  disabled={!isExercisesReadyToSubmit || isSubmitting}
                  data-testid="btn-submit-honey-lesson"
                  onClick={handleSubmitLesson}
                  className="min-h-[54px] w-full sm:w-auto px-8 py-3 rounded-2xl bg-[#78350F] hover:bg-[#5C2D0C] disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed text-amber-50 font-extrabold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>
                    {isSubmitting
                      ? 'جارٍ التحقق في السحابة...'
                      : 'إرسال الإجابات واعتماد الدرس'}
                  </span>
                </button>
              </div>
            </section>
          </div>
        )}
        </>
        )}
      </main>
    </div>
  );
};
