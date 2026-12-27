import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  CheckCircle2,
  Sparkles,
  Star,
  Award,
  ArrowRight,
  RotateCcw,
  Loader2,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { audioService } from '../services/audioService';
import type { AutoTaskSubmitResponse } from '../services/apiClient';
import type {
  StudentRecord,
  KG3MathStructuredAnswer,
  KG3MathExerciseSubmission,
  MathAutoAnswerPayload,
} from '../types/academy';
import {
  getKG3MathCurriculum,
  getKG3DayLesson,
  type KG3MathExercise,
} from '../data/kg3MathCurriculum';
import { SlideLessonContainer } from './SlideLessonContainer';
import { NumberTracingCanvas } from './NumberTracingCanvas';
import { NumberOrderDragExercise } from './NumberOrderDragExercise';
import {
  AcademyDayGateNotice,
  getAcademyDayAccessMode,
  isAcademyDayAccessAllowed,
  type AcademyDayGateProps,
} from './AcademyDayGate';

const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;

function toArabicNumeral(n: number): string {
  return String(n).replace(/\d/g, (d) => ARABIC_DIGITS[Number(d)] ?? d);
}

export interface KG3MathLessonViewProps extends AcademyDayGateProps {
  student: StudentRecord;
  classroomId: 'fun' | 'train';
  dayIndex?: number;
  onSelectDay: (day: number) => void;
  onClose: () => void;
  onSubmitAutoTask?: (
    subjectId: 'english' | 'math',
    answer: MathAutoAnswerPayload,
    dayOverride?: number
  ) => Promise<AutoTaskSubmitResponse>;
}

export const KG3MathLessonView: React.FC<KG3MathLessonViewProps> = ({
  student,
  classroomId,
  dayIndex = 1,
  academySettings,
  academySettingsLoaded,
  academySettingsError,
  onRetryAcademySettings,
  isSupervisorPreview,
  onSelectDay,
  onClose,
  onSubmitAutoTask,
}) => {
  const gateProps: AcademyDayGateProps = {
    academySettings,
    academySettingsLoaded,
    academySettingsError,
    onRetryAcademySettings,
    isSupervisorPreview,
  };
  const curriculum = useMemo(() => getKG3MathCurriculum(classroomId), [classroomId]);
  const [activeDay, setActiveDay] = useState<number>(dayIndex);
  const currentDayLesson = useMemo(
    () => getKG3DayLesson(classroomId, activeDay),
    [classroomId, activeDay]
  );
  const gateMode = getAcademyDayAccessMode(gateProps);
  const isDayAllowed = isAcademyDayAccessAllowed(activeDay, gateProps);
  const activeMathTask = student.days[activeDay]?.math;
  const isAlreadyApproved =
    activeMathTask?.status === 'auto_approved' ||
    activeMathTask?.status === 'teacher_approved';
  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(0);

  useEffect(() => {
    setActiveDay(dayIndex);
    setCurrentSlideIndex(0);
    setUserAnswers({});
    setFeedbackState({});
    setPassedTracings({});
    setSubmitResult(null);
    setSubmitError(null);
  }, [dayIndex, classroomId]);

  const [userAnswers, setUserAnswers] = useState<Record<string, any>>({});
  const [feedbackState, setFeedbackState] = useState<Record<string, 'correct' | 'incorrect' | null>>({});
  const [passedTracings, setPassedTracings] = useState<Record<number, boolean>>({});

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState<{
    ok: boolean;
    starsAwarded?: number;
    message: string;
  } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submitInFlightRef = useRef(false);

  const hasPlayedMathIntroRef = useRef(false);

  useEffect(() => {
    if (!hasPlayedMathIntroRef.current) {
      hasPlayedMathIntroRef.current = true;
      audioService.playCatalogClip('math_intro', { dedupeWindowMs: 2500 });
    }
    return () => {
      audioService.stopAllSpeech();
    };
  }, []);

  const handleSelectDayTab = (day: number) => {
    if (!isAcademyDayAccessAllowed(day, gateProps)) return;
    setActiveDay(day);
    setCurrentSlideIndex(0);
    setUserAnswers({});
    setFeedbackState({});
    setPassedTracings({});
    setSubmitResult(null);
    setSubmitError(null);
    onSelectDay(day);
  };


  const slides = useMemo(() => {
    const list: Array<{
      type: 'intro' | 'tracing' | 'exercise' | 'completion';
      title: string;
      subtitle: string;
      exercise?: KG3MathExercise;
      traceTarget?: number;
    }> = [];

    list.push({
      type: 'intro',
      title: currentDayLesson.titleAr,
      subtitle: currentDayLesson.subtitleAr,
    });

    if (currentDayLesson.writingPractice.enabled && currentDayLesson.writingPractice.traceTargets) {
      for (const num of currentDayLesson.writingPractice.traceTargets) {
        list.push({
          type: 'tracing',
          title: `تدريب كتابة وتتبع الرقم (${toArabicNumeral(num)})`,
          subtitle: 'مرر إصبعك أو قلمك على نقاط التتبع لتعلم كتابة الرقم بشكل صحيح',
          traceTarget: num,
        });
      }
    }

    if (currentDayLesson.exercises) {
      for (const ex of currentDayLesson.exercises) {
        list.push({
          type: 'exercise',
          title: currentDayLesson.titleAr,
          subtitle: currentDayLesson.subtitleAr,
          exercise: ex,
        });
      }
    }

    list.push({
      type: 'completion',
      title: 'أحسنت بطلنا البطل الرائع!',
      subtitle: 'أتممت درس اليوم بنجاح وحصلت على نجوم التميز',
    });

    return list;
  }, [currentDayLesson]);

  const totalSlides = slides.length;
  const currentSlide = slides[currentSlideIndex] ?? slides[0];

  const handleAnswer = (exerciseId: string, answerValue: any, correctAnswer: any) => {
    const isCorrect = JSON.stringify(answerValue) === JSON.stringify(correctAnswer);
    setUserAnswers((prev) => ({ ...prev, [exerciseId]: answerValue }));
    setFeedbackState((prev) => ({
      ...prev,
      [exerciseId]: isCorrect ? 'correct' : 'incorrect',
    }));
    audioService.playCatalogClip(
      isCorrect ? 'activity_success' : 'try_again',
      isCorrect ? undefined : { dedupeWindowMs: 2500 }
    );
  };

  const canNext = useMemo(() => {
    if (!currentSlide) return true;
    if (currentSlide.type === 'intro' || currentSlide.type === 'completion') {
      return true;
    }
    if (currentSlide.type === 'tracing' && currentSlide.traceTarget !== undefined) {
      return !!passedTracings[currentSlide.traceTarget];
    }
    if (currentSlide.type === 'exercise' && currentSlide.exercise) {
      const exId = currentSlide.exercise.id;
      return feedbackState[exId] === 'correct';
    }
    return true;
  }, [currentSlide, passedTracings, feedbackState]);

  const canPrev = isDayAllowed && currentSlideIndex > 0;

  const handleNext = () => {
    if (!isDayAllowed) return;
    if (currentSlideIndex < totalSlides - 1) {
      setCurrentSlideIndex((prev) => prev + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (!isDayAllowed) return;
    if (currentSlideIndex > 0) {
      setCurrentSlideIndex((prev) => prev - 1);
    }
  };

  const buildStructuredSubmission = (): KG3MathStructuredAnswer => {
    const exercises: KG3MathExerciseSubmission[] = [];

    for (const ex of currentDayLesson.exercises) {
      if (ex.kind === 'count_and_choose' || ex.kind === 'choose_target_number') {
        exercises.push({
          id: ex.id,
          kind: ex.kind,
          selectedNumber: userAnswers[ex.id] ?? ex.correctNumber,
        });
      } else if (ex.kind === 'addition_within_10') {
        exercises.push({
          id: ex.id,
          kind: 'addition_within_10',
          selectedNumber: userAnswers[ex.id] ?? ex.correctSum,
        });
      } else if (ex.kind === 'subtraction_within_10') {
        exercises.push({
          id: ex.id,
          kind: 'subtraction_within_10',
          selectedNumber: userAnswers[ex.id] ?? ex.correctDifference,
        });
      } else if (ex.kind === 'compare_greater_smaller') {
        exercises.push({
          id: ex.id,
          kind: 'compare_greater_smaller',
          greaterNumber: userAnswers[`${ex.id}_greater`] ?? ex.correctGreater,
          smallerNumber: userAnswers[`${ex.id}_smaller`] ?? ex.correctSmaller,
        });
      } else if (ex.kind === 'ordering_asc_desc') {
        const recorded = userAnswers[ex.id];
        exercises.push({
          id: ex.id,
          kind: 'ordering_asc_desc',
          ascending: recorded?.ascending ?? [...ex.correctAscending],
          descending: recorded?.descending ?? [...ex.correctDescending],
        });
      }
    }

    return {
      mode: 'kg3_math_v1',
      exercises,
    };
  };

  const isAllExercisesFilled = useMemo(() => {
    if (!currentDayLesson.exercises || currentDayLesson.exercises.length === 0) return true;
    for (const ex of currentDayLesson.exercises) {
      if (feedbackState[ex.id] !== 'correct') {
        return false;
      }
    }
    return true;
  }, [currentDayLesson, feedbackState]);

  const handleSubmit = async () => {
    if (submitInFlightRef.current || isSubmitting) return;
    if (!onSubmitAutoTask) return;

    submitInFlightRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const payload = buildStructuredSubmission();
      const res = await onSubmitAutoTask('math', payload, activeDay);
      const isAuthoritativelyApproved =
        res.approved === true &&
        (res.status === 'auto_approved' || res.status === 'teacher_approved');
      setSubmitResult({
        ok: isAuthoritativelyApproved,
        starsAwarded: isAuthoritativelyApproved ? res.starsAwarded : 0,
        message: res.feedback,
      });
      audioService.playCatalogClip(
        res.approved ? 'complete_activity' : 'try_again',
        res.approved ? undefined : { dedupeWindowMs: 2500 }
      );
    } catch (err: any) {
      setSubmitError(err?.message || 'حدث خطأ أثناء إرسال إجابات الدرس.');
    } finally {
      setIsSubmitting(false);
      submitInFlightRef.current = false;
    }
  };

  useEffect(() => {
    if (
      isDayAllowed &&
      currentSlide?.type === 'completion' &&
      !submitResult &&
      !isSubmitting &&
      !submitError &&
      onSubmitAutoTask &&
      isAllExercisesFilled
    ) {
      void handleSubmit();
    }
  }, [
    isDayAllowed,
    currentSlide?.type,
    submitResult,
    isSubmitting,
    submitError,
    onSubmitAutoTask,
    isAllExercisesFilled,
  ]);

  return (
    <SlideLessonContainer
      titleAr={curriculum.theme.nameAr}
      subtitleAr={currentDayLesson.titleAr}
      currentSlideIndex={currentSlideIndex}
      totalSlides={totalSlides}
      onPrev={handlePrev}
      onNext={handleNext}
      canPrev={isDayAllowed && canPrev}
      canNext={isDayAllowed && canNext}
      isLastSlide={!isDayAllowed || currentSlideIndex === totalSlides - 1}
      primaryColor={curriculum.theme.primaryColor}
      accentColor={curriculum.theme.accentColor}
      classroomNameAr={classroomId === 'fun' ? 'مملكة المرح KG3' : 'فصل القطار KG3'}
      onClose={onClose}
    >
      <div className="w-full mb-6 overflow-x-auto pb-2 flex gap-2 scrollbar-none">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((d) => {
          const isActive = d === activeDay;
          const isDayOpen = isAcademyDayAccessAllowed(d, gateProps);
          return (
            <button
              key={d}
              type="button"
              disabled={!isDayOpen}
              aria-disabled={!isDayOpen}
              data-kg3-math-day={d}
              data-day-locked={!isDayOpen ? 'true' : 'false'}
              onClick={() => handleSelectDayTab(d)}
              className={`px-3.5 py-1.5 rounded-xl font-black text-xs sm:text-sm whitespace-nowrap transition-all shadow-xs inline-flex items-center gap-1.5 ${
                !isDayOpen
                  ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-75'
                  : isActive
                  ? 'text-white shadow-md scale-105 cursor-pointer'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 cursor-pointer'
              }`}
              style={
                isDayOpen && isActive
                  ? { background: `linear-gradient(135deg, ${curriculum.theme.primaryColor}, ${curriculum.theme.accentColor})` }
                  : {}
              }
            >
              {!isDayOpen && <Lock className="w-3.5 h-3.5 shrink-0" />}
              <span>اليوم {toArabicNumeral(d)}</span>
            </button>
          );
        })}
      </div>

      {!isDayAllowed ? (
        <div className="w-full py-6">
          <AcademyDayGateNotice
            mode={gateMode}
            day={activeDay}
            subjectLabelAr={`عالم الأرقام — ${classroomId === 'fun' ? 'مملكة المرح KG3' : 'فصل القطار KG3'}`}
            errorMessage={academySettingsError}
            onRetry={onRetryAcademySettings}
            onClose={onClose}
          />
        </div>
      ) : (
      <div className="w-full flex flex-col items-center justify-center min-h-[380px]">
        {currentSlide?.type === 'intro' && (
          <div className="text-center space-y-6 max-w-xl py-6">
            <div
              className="w-24 h-24 mx-auto rounded-3xl flex items-center justify-center text-white shadow-xl transform rotate-3"
              style={{ background: `linear-gradient(135deg, ${curriculum.theme.primaryColor}, ${curriculum.theme.accentColor})` }}
            >
              <Sparkles className="w-12 h-12 animate-bounce" />
            </div>

            <div className="space-y-2">
              <span className="px-4 py-1.5 bg-purple-100 text-purple-700 rounded-full text-xs font-black tracking-wider">
                اليوم رقم {toArabicNumeral(activeDay)} من رحلة الأرقام
              </span>
              <h3 className="text-2xl sm:text-3xl font-black text-slate-800">
                {currentDayLesson.titleAr}
              </h3>
              <p className="text-slate-600 font-medium text-base sm:text-lg">
                {currentDayLesson.subtitleAr}
              </p>
            </div>

            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-amber-900 text-sm font-bold flex items-center justify-center gap-3 shadow-sm">
              <Star className="w-5 h-5 text-amber-500 fill-amber-400" />
              <span>الأرقام المتعلمة في هذا الدرس: {currentDayLesson.learnedNumbers.map((n) => toArabicNumeral(n)).join(' ، ')}</span>
            </div>

            <p className="text-xs text-slate-400 font-medium pt-2">
              اضغط على زر «التالي» في الأسفل للبدء في الأنشطة التفاعلية والمسلية!
            </p>
          </div>
        )}

        {currentSlide?.type === 'tracing' && currentSlide.traceTarget !== undefined && (
          <div className="w-full flex flex-col items-center space-y-4">
            <div className="text-center space-y-1">
              <h3 className="text-xl font-black text-slate-800">{currentSlide.title}</h3>
              <p className="text-sm text-slate-600 font-medium">{currentSlide.subtitle}</p>
            </div>

            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-lg w-full max-w-md flex flex-col items-center">
              <NumberTracingCanvas
                key={`${classroomId}_${currentDayLesson.day}_${currentSlide.traceTarget}`}
                targetNumber={currentSlide.traceTarget}
                labelAr={`رقم ${toArabicNumeral(currentSlide.traceTarget)}`}
                completed={!!passedTracings[currentSlide.traceTarget]}
                classroomTheme={classroomId}
                onPassed={(num) => {
                  setPassedTracings((prev) => ({ ...prev, [num]: true }));
                  audioService.playCatalogClip('activity_success');
                }}
              />
            </div>

            {passedTracings[currentSlide.traceTarget] && (
              <div className="flex items-center gap-2 text-emerald-600 bg-emerald-50 px-4 py-2 rounded-2xl border border-emerald-200 font-bold text-sm animate-fade-in">
                <CheckCircle2 className="w-5 h-5" />
                <span>أحسنت! تم اجتياز تتبع الرقم بنجاح. يمكنك الانتقال للشريحة التالية.</span>
              </div>
            )}
          </div>
        )}

        {currentSlide?.type === 'exercise' && currentSlide.exercise && (() => {
          const ex = currentSlide.exercise as any;
          const feedback = feedbackState[ex.id];

          return (
            <div className="w-full max-w-xl flex flex-col space-y-6">
              <div className="text-center space-y-2">
                <span className="px-3 py-1 bg-slate-100 text-slate-700 rounded-full text-xs font-black">
                  نشاط تفاعلي
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-slate-800">
                  {ex.promptAr}
                </h3>
              </div>

              {(ex.kind === 'count_and_choose' || ex.kind === 'choose_target_number' || ex.kind === 'addition_within_10' || ex.kind === 'subtraction_within_10') && (
                <div className="flex flex-col items-center space-y-6">
                  {ex.kind === 'count_and_choose' && ex.visualCount && (
                    <div className="bg-amber-50/80 border border-amber-200 rounded-3xl p-6 w-full flex flex-wrap items-center justify-center gap-3 shadow-inner">
                      {Array.from({ length: ex.visualCount }).map((_, i) => (
                        <div
                          key={i}
                          className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-white font-black text-lg flex items-center justify-center shadow-md transform hover:scale-110 transition-transform"
                        >
                          ⭐
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 w-full">
                    {ex.options.map((opt: number) => {
                      const correctAnswer =
                        ex.kind === 'count_and_choose' || ex.kind === 'choose_target_number'
                          ? ex.correctNumber
                          : ex.kind === 'addition_within_10'
                          ? ex.correctSum
                          : ex.correctDifference;

                      const isSelected = userAnswers[ex.id] === opt;
                      const isCorrectOpt = opt === correctAnswer;

                      return (
                        <button
                          key={opt}
                          onClick={() => handleAnswer(ex.id, opt, correctAnswer)}
                          className={`py-4 px-6 rounded-2xl font-black text-2xl transition-all shadow-md cursor-pointer flex flex-col items-center justify-center gap-1 ${
                            isSelected
                              ? isCorrectOpt
                                ? 'bg-emerald-600 text-white border-4 border-emerald-400 shadow-lg scale-105'
                                : 'bg-rose-500 text-white border-4 border-rose-300'
                              : 'bg-white hover:bg-slate-50 text-slate-800 border-2 border-slate-200'
                          }`}
                        >
                          <span>{toArabicNumeral(opt)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {ex.kind === 'compare_greater_smaller' && (
                <div className="space-y-4">
                  <div className="bg-purple-50 border border-purple-200 p-4 rounded-2xl space-y-3">
                    <p className="font-bold text-slate-800">{ex.promptGreaterAr}</p>
                    <div className="flex gap-3">
                      {ex.greaterPair.map((n: number) => {
                        const isSelected = userAnswers[`${ex.id}_greater`] === n;
                        const isCorrect = n === ex.correctGreater;
                        return (
                          <button
                            key={n}
                            onClick={() => {
                              setUserAnswers((prev) => ({ ...prev, [`${ex.id}_greater`]: n }));
                              const otherSmall = userAnswers[`${ex.id}_smaller`];
                              const bothCorrect = n === ex.correctGreater && otherSmall === ex.correctSmaller;
                              setFeedbackState((prev) => ({
                                ...prev,
                                [ex.id]: bothCorrect ? 'correct' : 'incorrect',
                              }));
                              audioService.playCatalogClip(
                                n === ex.correctGreater ? 'activity_success' : 'try_again',
                                n === ex.correctGreater ? undefined : { dedupeWindowMs: 2500 }
                              );
                            }}
                            className={`flex-1 py-3 rounded-xl font-black text-xl transition-all cursor-pointer ${
                              isSelected
                                ? isCorrect
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-rose-500 text-white'
                                : 'bg-white text-slate-800 border border-purple-200 hover:bg-purple-100'
                            }`}
                          >
                            {toArabicNumeral(n)}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="bg-sky-50 border border-sky-200 p-4 rounded-2xl space-y-3">
                    <p className="font-bold text-slate-800">{ex.promptSmallerAr}</p>
                    <div className="flex gap-3">
                      {ex.smallerPair.map((n: number) => {
                        const isSelected = userAnswers[`${ex.id}_smaller`] === n;
                        const isCorrect = n === ex.correctSmaller;
                        return (
                          <button
                            key={n}
                            onClick={() => {
                              setUserAnswers((prev) => ({ ...prev, [`${ex.id}_smaller`]: n }));
                              const otherGreat = userAnswers[`${ex.id}_greater`];
                              const bothCorrect = otherGreat === ex.correctGreater && n === ex.correctSmaller;
                              setFeedbackState((prev) => ({
                                ...prev,
                                [ex.id]: bothCorrect ? 'correct' : 'incorrect',
                              }));
                              audioService.playCatalogClip(
                                n === ex.correctSmaller ? 'activity_success' : 'try_again',
                                n === ex.correctSmaller ? undefined : { dedupeWindowMs: 2500 }
                              );
                            }}
                            className={`flex-1 py-3 rounded-xl font-black text-xl transition-all cursor-pointer ${
                              isSelected
                                ? isCorrect
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-rose-500 text-white'
                                : 'bg-white text-slate-800 border border-sky-200 hover:bg-sky-100'
                            }`}
                          >
                            {toArabicNumeral(n)}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {ex.kind === 'ordering_asc_desc' && (
                <NumberOrderDragExercise
                  key={`${classroomId}_${activeDay}_${ex.id}`}
                  promptAscAr={ex.promptAscAr}
                  promptDescAr={ex.promptDescAr}
                  ascendingItems={ex.ascendingItems}
                  descendingItems={ex.descendingItems}
                  correctAscending={ex.correctAscending}
                  correctDescending={ex.correctDescending}
                  ascendingValue={userAnswers[ex.id]?.ascending ?? []}
                  descendingValue={userAnswers[ex.id]?.descending ?? []}
                  classroomTheme={classroomId}
                  onChangeAscending={(nextAsc) => {
                    const prevEntry = userAnswers[ex.id] ?? { ascending: [], descending: [] };
                    const nextEntry = { ascending: nextAsc, descending: prevEntry.descending };
                    setUserAnswers((prev) => ({ ...prev, [ex.id]: nextEntry }));
                    const bothDone =
                      JSON.stringify(nextEntry.ascending) === JSON.stringify(ex.correctAscending) &&
                      JSON.stringify(nextEntry.descending) === JSON.stringify(ex.correctDescending);
                    setFeedbackState((prev) => ({
                      ...prev,
                      [ex.id]: bothDone ? 'correct' : null,
                    }));
                  }}
                  onChangeDescending={(nextDesc) => {
                    const prevEntry = userAnswers[ex.id] ?? { ascending: [], descending: [] };
                    const nextEntry = { ascending: prevEntry.ascending, descending: nextDesc };
                    setUserAnswers((prev) => ({ ...prev, [ex.id]: nextEntry }));
                    const bothDone =
                      JSON.stringify(nextEntry.ascending) === JSON.stringify(ex.correctAscending) &&
                      JSON.stringify(nextEntry.descending) === JSON.stringify(ex.correctDescending);
                    setFeedbackState((prev) => ({
                      ...prev,
                      [ex.id]: bothDone ? 'correct' : null,
                    }));
                  }}
                  onOrderError={() => {
                    audioService.playCatalogClip('try_again', { dedupeWindowMs: 2500 });
                  }}
                  onTrackComplete={() => {
                    audioService.playCatalogClip('activity_success');
                  }}
                />
              )}

              {feedback === 'correct' && (
                <div className="flex items-center justify-center gap-2 text-emerald-700 bg-emerald-50 py-3 px-4 rounded-2xl border border-emerald-200 font-bold text-base animate-fade-in shadow-xs">
                  <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                  <span>إجابة صحيحة وممتازة! أحسنت صنعًا.</span>
                </div>
              )}

              {feedback === 'incorrect' && (
                <div className="flex items-center justify-center gap-2 text-rose-700 bg-rose-50 py-3 px-4 rounded-2xl border border-rose-200 font-bold text-base animate-fade-in shadow-xs">
                  <RotateCcw className="w-5 h-5 text-rose-600" />
                  <span>حاول مرة أخرى! فكر في الإجابة الصحيحة.</span>
                </div>
              )}
            </div>
          );
        })()}

        {currentSlide?.type === 'completion' && (
          <div className="text-center space-y-6 max-w-lg py-6 animate-fade-in">
            <div className="w-28 h-28 mx-auto rounded-full bg-amber-100 flex items-center justify-center text-amber-500 shadow-inner">
              <Award className="w-16 h-16 animate-bounce" />
            </div>

            <div className="space-y-2">
              <h3 className="text-2xl sm:text-3xl font-black text-slate-900">
                أكملت درس الرياضيات بنجاح!
              </h3>
              <p className="text-slate-600 font-medium text-base">
                أظهرت تفوقًا كبيرًا في أنشطة اليوم وفهمك الممتاز للأرقام والمهارات الحسابية.
              </p>
            </div>

            {/* Live Server Submission Feedback */}
            {isSubmitting && (
              <div className="flex items-center justify-center gap-3 bg-sky-50 border border-sky-200 py-3.5 px-6 rounded-2xl shadow-sm text-sky-800 font-bold text-sm">
                <Loader2 className="w-5 h-5 animate-spin text-sky-600" />
                <span>جارٍ اعتماد إنجازك وحفظ النجوم في السحابة...</span>
              </div>
            )}

            {submitResult && submitResult.ok && (
              <div className="flex flex-col items-center justify-center gap-1.5 bg-emerald-50 border border-emerald-200 py-3.5 px-6 rounded-2xl shadow-sm text-emerald-900">
                <div className="flex items-center gap-2">
                  <Star className="w-6 h-6 text-amber-500 fill-amber-400" />
                  <span className="font-black text-base sm:text-lg">
                    {submitResult.starsAwarded && submitResult.starsAwarded > 0
                      ? `+${toArabicNumeral(submitResult.starsAwarded)} نجوم أسطورية أُضيفت لرصيدك!`
                      : 'الدرس مكتمل مسبقًا — تم حفظ تقدمك دون تكرار النجوم ⭐'}
                  </span>
                </div>
                {submitResult.message && (
                  <p className="text-xs text-emerald-700 font-medium">{submitResult.message}</p>
                )}
              </div>
            )}

            {(submitError || (submitResult && !submitResult.ok)) && (
              <div className="flex flex-col items-center justify-center gap-2 bg-rose-50 border border-rose-200 py-3.5 px-6 rounded-2xl shadow-sm text-rose-900">
                <div className="flex items-center gap-2 text-rose-700 font-bold text-sm">
                  <AlertCircle className="w-5 h-5" />
                  <span>{submitError || submitResult?.message || 'تعذر اعتماد الدرس حاليًا.'}</span>
                </div>
                <button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer"
                >
                  إعادة المحاولة
                </button>
              </div>
            )}

            {!isSubmitting && !submitResult && !submitError && (
              <div className="flex flex-col items-center justify-center gap-2.5 bg-slate-50 border border-slate-200 py-3.5 px-6 rounded-2xl shadow-sm text-slate-800">
                <p className="font-bold text-sm">
                  {isAlreadyApproved
                    ? 'هذا الدرس معتمد مسبقًا في سجلّك — لم تُضَف نجوم جديدة.'
                    : 'لم تُحفظ النجوم بعد — سيتم اعتمادها فور تأكيد الخادم.'}
                </p>
                {onSubmitAutoTask && isAllExercisesFilled && isDayAllowed && !isAlreadyApproved && (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    className="px-4 py-2 rounded-xl text-xs font-extrabold text-white transition-opacity hover:opacity-95 cursor-pointer"
                    style={{ background: `linear-gradient(135deg, ${curriculum.theme.primaryColor}, ${curriculum.theme.accentColor})` }}
                  >
                    إرسال الإجابات واعتماد النجوم
                  </button>
                )}
              </div>
            )}

            <button
              onClick={onClose}
              className="w-full py-3.5 rounded-2xl font-black text-white text-lg shadow-lg hover:opacity-95 transition-opacity cursor-pointer flex items-center justify-center gap-2"
              style={{ background: `linear-gradient(135deg, ${curriculum.theme.primaryColor}, ${curriculum.theme.accentColor})` }}
            >
              <span>العودة للرئيسية</span>
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        )}
      </div>
      )}
    </SlideLessonContainer>
  );
};
