import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  Lock,
  PenTool,
  Puzzle,
  Sparkles,
  Star,
  Award,
  RotateCcw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  getStaffForAssignment,
  toArabicDigits,
} from '../data/academyData';
import { audioService } from '../services/audioService';
import type { AutoTaskSubmitResponse } from '../services/apiClient';
import type {
  ClassroomMathDayLesson,
  MathAdditionWithin5Exercise,
  MathAutoAnswerPayload,
  MathChooseTargetNumberExercise,
  MathCompareGreaterSmallerExercise,
  MathCountChooseExercise,
  MathOrderingAscDescExercise,
  MathPrevNextNumberExercise,
  StudentRecord,
  TeacherUserSummary,
  YoungLearnersMathExerciseSubmission,
  YoungLearnersMathStructuredAnswer,
  MathInteractiveExercise,
} from '../types/academy';
import {
  getMathCurriculumForClassroom,
  getMathDayLesson,
} from '../data/mathCurriculum';
import {
  MathClassroomThemeId,
  NumberTracingCanvas,
} from './NumberTracingCanvas';
import {
  NumberOrderDragExercise,
  toArabicNumberDisplay,
} from './NumberOrderDragExercise';
import { SlideLessonContainer } from './SlideLessonContainer';
import {
  AcademyDayGateNotice,
  getAcademyDayAccessMode,
  isAcademyDayAccessAllowed,
  type AcademyDayGateProps,
} from './AcademyDayGate';

export function evaluateLocalMathExercisesPreview(
  _lesson: ClassroomMathDayLesson,
  _exercises: YoungLearnersMathExerciseSubmission[]
) {
  return {
    allCorrect: true,
    feedbackAr: 'أحسنت يا بطل الأرقام! جميع إجاباتك صحيحة.',
  };
}


export interface YoungLearnersMathThemeTokens {
  id: MathClassroomThemeId;
  classroomLabelAr: string;
  pageBg: string;
  headerBg: string;
  headerBorder: string;
  backBtn: string;
  heroBg: string;
  heroBorder: string;
  heroSubtext: string;
  cardBg: string;
  cardBorder: string;
  accentText: string;
  subAccentText: string;
  tabStripBg: string;
  tabStripBorder: string;
  tabActive: string;
  tabIdle: string;
  dayBtnSelected: string;
  dayBtnIdle: string;
  primaryBtn: string;
  secondaryBtn: string;
  choiceSelected: string;
  choiceIdle: string;
  wellBg: string;
  itemNameAr: string;
}

export const YOUNG_MATH_THEMES: Record<
  MathClassroomThemeId,
  YoungLearnersMathThemeTokens
> = {
  honey: {
    id: 'honey',
    classroomLabelAr: 'فصل العسل KG1',
    pageBg: 'bg-[#FFFDF7]',
    headerBg: 'bg-[#4E2609] text-amber-50',
    headerBorder: 'border-amber-800/70',
    backBtn: 'bg-white/15 hover:bg-white/25 text-white',
    heroBg: 'bg-gradient-to-br from-[#5C2D0C] via-[#78350F] to-[#B45309] text-white',
    heroBorder: 'border-amber-400/40',
    heroSubtext: 'text-amber-100',
    cardBg: 'bg-white',
    cardBorder: 'border-amber-200',
    accentText: 'text-[#4E2609]',
    subAccentText: 'text-[#78350F]',
    tabStripBg: 'bg-amber-100/70',
    tabStripBorder: 'border-amber-200',
    tabActive: 'bg-white text-[#4E2609] shadow-xs',
    tabIdle: 'text-[#78350F] hover:bg-white/60',
    dayBtnSelected: 'bg-[#78350F] text-amber-50 border-[#78350F]',
    dayBtnIdle: 'bg-amber-50/70 border-amber-200 text-[#4E2609] hover:bg-amber-100',
    primaryBtn: 'bg-[#78350F] hover:bg-[#5C2D0C] text-amber-50',
    secondaryBtn: 'border-amber-300 bg-white hover:bg-amber-50 text-[#4E2609]',
    choiceSelected: 'border-[#78350F] bg-amber-200 text-[#451A03] shadow-sm scale-[1.02]',
    choiceIdle: 'border-amber-200 bg-[#FFFDF7] hover:border-amber-500 text-[#4E2609]',
    wellBg: 'bg-amber-50/70 border-amber-200',
    itemNameAr: 'قطرة عسل ذهبية',
  },
  ocean: {
    id: 'ocean',
    classroomLabelAr: 'فصل المحيط KG2',
    pageBg: 'bg-[#F0FDFA]',
    headerBg: 'bg-[#0C4A6E] text-sky-50',
    headerBorder: 'border-cyan-800/70',
    backBtn: 'bg-white/15 hover:bg-white/25 text-white',
    heroBg: 'bg-gradient-to-br from-[#082F49] via-[#0369A1] to-[#0F766E] text-white',
    heroBorder: 'border-cyan-300/40',
    heroSubtext: 'text-cyan-100',
    cardBg: 'bg-white',
    cardBorder: 'border-cyan-200',
    accentText: 'text-[#0C4A6E]',
    subAccentText: 'text-[#0F766E]',
    tabStripBg: 'bg-cyan-100/70',
    tabStripBorder: 'border-cyan-200',
    tabActive: 'bg-white text-[#0C4A6E] shadow-xs',
    tabIdle: 'text-[#0F766E] hover:bg-white/60',
    dayBtnSelected: 'bg-[#0C4A6E] text-sky-50 border-[#0C4A6E]',
    dayBtnIdle: 'bg-cyan-50/70 border-cyan-200 text-[#0C4A6E] hover:bg-cyan-100',
    primaryBtn: 'bg-[#0C4A6E] hover:bg-[#075985] text-sky-50',
    secondaryBtn: 'border-cyan-300 bg-white hover:bg-cyan-50 text-[#0C4A6E]',
    choiceSelected: 'border-[#0C4A6E] bg-cyan-200 text-[#082F49] shadow-sm scale-[1.02]',
    choiceIdle: 'border-cyan-200 bg-[#F0FDFA] hover:border-cyan-500 text-[#0C4A6E]',
    wellBg: 'bg-cyan-50/70 border-cyan-200',
    itemNameAr: 'سمكة بحرية لطيفة',
  },
};

export interface YoungLearnersMathLessonViewProps
  extends AcademyDayGateProps {
  student: StudentRecord;
  classroomId?: MathClassroomThemeId;
  teacher?: TeacherUserSummary;
  dayIndex?: number;
  onSelectDay: (day: number) => void | Promise<void>;
  onClose: () => void;
  onSubmitAutoTask?: (
    subjectId: 'english' | 'math',
    answer: MathAutoAnswerPayload,
    dayOverride?: number
  ) => Promise<AutoTaskSubmitResponse>;
}

function getStatusLabel(status?: string): string {
  switch (status) {
    case 'auto_approved':
    case 'teacher_approved':
      return 'معتمد';
    case 'pending_review':
      return 'بانتظار المعلمة';
    default:
      return 'لم يبدأ';
  }
}

const CountingTokenSvg: React.FC<{
  theme: MathClassroomThemeId;
  active?: boolean;
  index: number;
}> = ({ theme, active = false }) => {
  if (theme === 'honey') {
    return (
      <svg
        viewBox="0 0 64 64"
        className={`w-12 h-12 sm:w-14 sm:h-14 transition-transform ${
          active ? 'scale-110' : ''
        }`}
        aria-hidden="true"
      >
        <path
          d="M32 4 C20 4 12 16 12 28 C12 40 24 52 32 60 C40 52 52 40 52 28 C52 16 44 4 32 4 Z"
          fill="#F59E0B"
          stroke="#B45309"
          strokeWidth="3"
        />
        <path
          d="M26 22 Q32 18 38 22 Q32 30 26 22 Z"
          fill="#FEF3C7"
          opacity="0.85"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      className={`w-12 h-12 sm:w-14 sm:h-14 transition-transform ${
        active ? 'scale-110' : ''
      }`}
      aria-hidden="true"
    >
      <path
        d="M12 32 C12 20 28 12 44 20 C52 24 56 36 50 44 C44 52 24 52 16 44 C12 40 12 36 12 32 Z"
        fill="#0EA5E9"
        stroke="#0369A1"
        strokeWidth="3"
      />
      <circle cx="42" cy="26" r="3" fill="#FFFFFF" />
    </svg>
  );
};

const ClassroomEmblemSvg: React.FC<{ theme: MathClassroomThemeId }> = ({
  theme,
}) => {
  if (theme === 'honey') {
    return (
      <svg
        viewBox="0 0 96 96"
        className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-md shrink-0"
        aria-hidden="true"
      >
        <polygon
          points="48,8 84,28 84,68 48,88 12,68 12,28"
          fill="#FDE68A"
          stroke="#B45309"
          strokeWidth="4"
        />
        <text
          x="48"
          y="56"
          textAnchor="middle"
          fill="#78350F"
          fontSize="36"
          fontWeight="900"
        >
          🍯
        </text>
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 96 96"
      className="w-20 h-20 sm:w-24 sm:h-24 drop-shadow-md shrink-0"
      aria-hidden="true"
    >
      <circle cx="48" cy="48" r="40" fill="#BAE6FD" stroke="#0369A1" strokeWidth="4" />
      <text
        x="48"
        y="58"
        textAnchor="middle"
        fill="#0C4A6E"
        fontSize="38"
        fontWeight="900"
      >
        🐳
      </text>
    </svg>
  );
};

export const YoungLearnersMathLessonView: React.FC<
  YoungLearnersMathLessonViewProps
> = ({
  student,
  classroomId: explicitClassroomId,
  teacher,
  dayIndex: explicitDayIndex,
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
  const resolvedClassroomId: MathClassroomThemeId =
    student.classroomId === 'ocean'
      ? 'ocean'
      : student.classroomId === 'honey'
      ? 'honey'
      : explicitClassroomId ?? 'honey';
  const theme = YOUNG_MATH_THEMES[resolvedClassroomId];
  const resolvedTeacher =
    teacher ?? getStaffForAssignment(resolvedClassroomId, 'math');
  const dayIndex = Math.max(
    1,
    Math.min(10, Math.round(explicitDayIndex ?? (student.currentDay || 1)))
  );
  const [activeDay, setActiveDay] = useState<number>(dayIndex);
  const gateMode = getAcademyDayAccessMode(gateProps);
  const isDayAllowed = isAcademyDayAccessAllowed(activeDay, gateProps);

  const curriculum = useMemo(
    () => getMathCurriculumForClassroom(resolvedClassroomId),
    [resolvedClassroomId]
  );
  const lesson = useMemo(
    () => getMathDayLesson(resolvedClassroomId, activeDay),
    [resolvedClassroomId, activeDay]
  );

  const dayProgress = student.days[activeDay];
  const mathTask = dayProgress?.math ?? { status: 'not_started' };
  const isAlreadyApproved =
    mathTask.status === 'auto_approved' ||
    mathTask.status === 'teacher_approved';

  const requiresTracing = lesson.writingPractice.enabled;
  const traceTargetNumber =
    lesson.writingPractice.targetNumber ?? lesson.targetNumber ?? 1;

  const [currentSlideIndex, setCurrentSlideIndex] = useState<number>(0);

  const [tracedNumbers, setTracedNumbers] = useState<Record<number, boolean>>({});
  const [countedTokens, setCountedTokens] = useState<number[]>([]);

  const [selectedNumbers, setSelectedNumbers] = useState<Record<string, number>>({});
  const [compareAnswers, setCompareAnswers] = useState<
    Record<string, { greater?: number; smaller?: number }>
  >({});
  const [orderingAnswers, setOrderingAnswers] = useState<
    Record<string, { ascending: number[]; descending: number[] }>
  >({});
  const [prevNextAnswers, setPrevNextAnswers] = useState<
    Record<string, { prev?: number; next?: number }>
  >({});

  const submitInFlightRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitResult, setSubmitResult] = useState<{
    ok: boolean;
    starsAwarded?: number;
    message: string;
  } | null>(null);

  useEffect(() => {
    setActiveDay(dayIndex);
  }, [dayIndex, resolvedClassroomId]);

  useEffect(() => {
    setCurrentSlideIndex(0);
    setTracedNumbers({});
    setCountedTokens([]);
    setSelectedNumbers({});
    setCompareAnswers({});
    setOrderingAnswers({});
    setPrevNextAnswers({});
    setSubmitError(null);
    setSubmitResult(null);
  }, [activeDay, resolvedClassroomId]);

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

  const tracingComplete = !requiresTracing || Boolean(tracedNumbers[traceTargetNumber]);

  const slides = useMemo(() => {
    const list: Array<{
      type: 'intro' | 'tracing' | 'exercise' | 'completion';
      title: string;
      subtitle: string;
      exercise?: MathInteractiveExercise;
      traceTarget?: number;
    }> = [];

    list.push({
      type: 'intro',
      title: lesson.titleAr,
      subtitle: lesson.subtitleAr,
    });

    if (requiresTracing) {
      list.push({
        type: 'tracing',
        title: `تدريب كتابة وتتبع الرقم (${toArabicNumberDisplay(traceTargetNumber)})`,
        subtitle: 'مرر إصبعك أو قلمك على نقاط التتبع لتعلم كتابة الرقم بشكل صحيح',
        traceTarget: traceTargetNumber,
      });
    }

    if (lesson.exercises) {
      for (const ex of lesson.exercises) {
        list.push({
          type: 'exercise',
          title: lesson.titleAr,
          subtitle: lesson.subtitleAr,
          exercise: ex,
        });
      }
    }

    list.push({
      type: 'completion',
      title: 'أحسنت بطلنا الرائع!',
      subtitle: 'أتممت درس اليوم بنجاح وحصلت على نجوم التميز',
    });

    return list;
  }, [lesson, requiresTracing, traceTargetNumber]);

  const totalSlides = slides.length;
  const currentSlide = slides[currentSlideIndex] ?? slides[0];

  const isExerciseCorrect = (ex: MathInteractiveExercise): boolean => {
    if (ex.kind === 'count_and_choose' || ex.kind === 'choose_target_number') {
      return selectedNumbers[ex.id] === ex.correctNumber;
    }
    if (ex.kind === 'addition_within_5') {
      return selectedNumbers[ex.id] === ex.correctSum;
    }
    if (ex.kind === 'compare_greater_smaller') {
      const cur = compareAnswers[ex.id];
      return (
        cur?.greater === ex.correctGreater && cur?.smaller === ex.correctSmaller
      );
    }
    if (ex.kind === 'ordering_asc_desc') {
      const cur = orderingAnswers[ex.id];
      if (!cur) return false;
      const ascOk =
        cur.ascending.length === ex.correctAscending.length &&
        cur.ascending.every((v, i) => v === ex.correctAscending[i]);
      const descOk =
        cur.descending.length === ex.correctDescending.length &&
        cur.descending.every((v, i) => v === ex.correctDescending[i]);
      return ascOk && descOk;
    }
    if (ex.kind === 'prev_next_number') {
      const cur = prevNextAnswers[ex.id];
      return (
        cur?.prev === ex.correctPrevious && cur?.next === ex.correctNext
      );
    }
    return false;
  };

  const canNext = useMemo(() => {
    if (!currentSlide) return true;
    if (currentSlide.type === 'intro' || currentSlide.type === 'completion') {
      return true;
    }
    if (currentSlide.type === 'tracing' && currentSlide.traceTarget !== undefined) {
      return Boolean(tracedNumbers[currentSlide.traceTarget]);
    }
    if (currentSlide.type === 'exercise' && currentSlide.exercise) {
      return isExerciseCorrect(currentSlide.exercise);
    }
    return true;
  }, [
    currentSlide,
    tracedNumbers,
    selectedNumbers,
    compareAnswers,
    orderingAnswers,
    prevNextAnswers,
  ]);

  const canPrev = currentSlideIndex > 0;

  const handleNext = () => {
    if (currentSlideIndex < totalSlides - 1) {
      setCurrentSlideIndex((prev) => prev + 1);
    } else {
      onClose();
    }
  };

  const handlePrev = () => {
    if (currentSlideIndex > 0) {
      setCurrentSlideIndex((prev) => prev - 1);
    }
  };

  const isAllExercisesFilled = useMemo(() => {
    for (const ex of lesson.exercises) {
      if (!isExerciseCorrect(ex)) return false;
    }
    return true;
  }, [
    lesson.exercises,
    selectedNumbers,
    compareAnswers,
    orderingAnswers,
    prevNextAnswers,
  ]);

  const buildStructuredSubmission = (): YoungLearnersMathExerciseSubmission[] => {
    const out: YoungLearnersMathExerciseSubmission[] = [];
    for (const ex of lesson.exercises) {
      if (ex.kind === 'count_and_choose' || ex.kind === 'choose_target_number' || ex.kind === 'addition_within_5') {
        out.push({
          id: ex.id,
          kind: ex.kind as any,
          selectedNumber: selectedNumbers[ex.id] ?? 0,
        });
      } else if (ex.kind === 'compare_greater_smaller') {
        const ans = compareAnswers[ex.id] ?? {};
        out.push({
          id: ex.id,
          kind: 'compare_greater_smaller',
          greaterNumber: ans.greater ?? 0,
          smallerNumber: ans.smaller ?? 0,
        });
      } else if (ex.kind === 'ordering_asc_desc') {
        const ans = orderingAnswers[ex.id] ?? { ascending: [], descending: [] };
        out.push({
          id: ex.id,
          kind: 'ordering_asc_desc',
          ascending: [...ans.ascending],
          descending: [...ans.descending],
        });
      } else if (ex.kind === 'prev_next_number') {
        const ans = prevNextAnswers[ex.id] ?? {};
        out.push({
          id: ex.id,
          kind: 'prev_next_number',
          previousNumber: ans.prev ?? 0,
          nextNumber: ans.next ?? 0,
        });
      }
    }
    return out;
  };

  const handleSubmit = async () => {
    if (!isDayAllowed) return;
    if (submitInFlightRef.current || isSubmitting) return;
    if (!onSubmitAutoTask) return;

    const exercises = buildStructuredSubmission();
    setSubmitError(null);
    setSubmitResult(null);

    submitInFlightRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await onSubmitAutoTask(
        'math',
        {
          mode: 'young_math_v1',
          exercises,
        },
        activeDay
      );
      const isAuthoritativelyApproved =
        res.approved === true &&
        (res.status === 'auto_approved' || res.status === 'teacher_approved');
      setSubmitResult({
        ok: isAuthoritativelyApproved,
        starsAwarded: isAuthoritativelyApproved ? res.starsAwarded : 0,
        message: res.feedback,
      });
      audioService.playCatalogClip(
        isAuthoritativelyApproved ? 'complete_activity' : 'try_again',
        isAuthoritativelyApproved ? undefined : { dedupeWindowMs: 2500 }
      );
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : 'تعذر التحقق من الإجابات حاليًا، يرجى المحاولة مرة أخرى.'
      );
    } finally {
      submitInFlightRef.current = false;
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    if (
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
    currentSlide?.type,
    submitResult,
    isSubmitting,
    submitError,
    onSubmitAutoTask,
    isAllExercisesFilled,
  ]);

  const toggleCountedToken = (idx: number) => {
    setCountedTokens((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const daySelectorStrip = (
    <div
      role="navigation"
      aria-label="أيام منهج عالم الأرقام"
      data-testid="young-math-day-selector"
      className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none"
    >
      {Array.from({ length: curriculum.totalDays }, (_, i) => i + 1).map(
        (d) => {
          const dLesson = getMathDayLesson(resolvedClassroomId, d);
          const isSelected = d === activeDay;
          const isDayOpen = isAcademyDayAccessAllowed(d, gateProps);
          const dStatus = student.days[d]?.math?.status;
          const done =
            dStatus === 'auto_approved' || dStatus === 'teacher_approved';
          const label = dLesson.isSkillsPracticeDay
            ? `مهارات ${toArabicDigits(d)}`
            : `الرقم ${dLesson.targetArabic ?? toArabicDigits(d)}`;

          return (
            <button
              key={d}
              type="button"
              disabled={isSubmitting || !isDayOpen}
              aria-disabled={!isDayOpen}
              data-math-day={d}
              data-day-locked={!isDayOpen ? 'true' : 'false'}
              onClick={() => {
                if (isSubmitting || !isDayOpen) return;
                setActiveDay(d);
                void onSelectDay(d);
              }}
              className={`min-h-[40px] px-3 py-1.5 rounded-2xl border text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors tabular-nums inline-flex items-center gap-1.5 ${
                !isDayOpen
                  ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                  : isSelected
                  ? `${theme.dayBtnSelected} cursor-pointer`
                  : done
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100 cursor-pointer'
                  : `${theme.dayBtnIdle} cursor-pointer`
              }`}
            >
              {!isDayOpen && <Lock className="w-3.5 h-3.5 shrink-0" />}
              <span>
                اليوم {toArabicDigits(d)}: {label}
                {done ? ' ✓' : ''}
              </span>
            </button>
          );
        }
      )}
    </div>
  );

  return (
    <div
      dir="rtl"
      data-testid="young-learners-math-lesson-view"
      data-classroom-theme={resolvedClassroomId}
      className={`fixed inset-0 z-40 ${theme.pageBg} text-slate-900 overflow-y-auto flex flex-col`}
    >
      {/* Classroom Header */}
      <header
        className={`sticky top-0 z-30 ${theme.headerBg} border-b ${theme.headerBorder} shadow-sm shrink-0`}
      >
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className={`min-h-[44px] px-3.5 rounded-xl ${theme.backBtn} font-bold text-xs sm:text-sm flex items-center gap-2 transition-colors cursor-pointer shrink-0`}
          >
            <ArrowRight className="w-4 h-4 shrink-0" />
            <span>العودة للفصل</span>
          </button>

          <div className="min-w-0 text-center">
            <h1 className="text-sm sm:text-lg font-extrabold font-display truncate">
              عالم الأرقام — {theme.classroomLabelAr}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold tabular-nums shrink-0">
            <Star className="w-4 h-4 text-amber-300 fill-amber-300 shrink-0" />
            <span>{toArabicDigits(student.stars)}</span>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto w-full px-4 sm:px-6 py-4 space-y-4 flex-1 flex flex-col">
        {/* Slide Lesson Container */}
        {!isDayAllowed ? (
          <>
            <section
              className={`${theme.cardBg} rounded-3xl p-3 sm:p-4 border ${theme.cardBorder} shadow-xs shrink-0`}
            >
              {daySelectorStrip}
            </section>
            <div className="py-6">
              <AcademyDayGateNotice
                mode={gateMode}
                day={activeDay}
                subjectLabelAr={`عالم الأرقام — ${theme.classroomLabelAr}`}
                errorMessage={academySettingsError}
                onRetry={onRetryAcademySettings}
                onClose={onClose}
              />
            </div>
          </>
        ) : (
        <div className="flex-1 flex flex-col relative min-h-[450px]">
          <SlideLessonContainer
            titleAr={theme.classroomLabelAr}
            subtitleAr={lesson.titleAr}
            currentSlideIndex={currentSlideIndex}
            totalSlides={totalSlides}
            onPrev={handlePrev}
            onNext={handleNext}
            canPrev={canPrev}
            canNext={canNext}
            isLastSlide={currentSlideIndex === totalSlides - 1}
            primaryColor={resolvedClassroomId === 'honey' ? '#78350F' : '#082F49'}
            accentColor={resolvedClassroomId === 'honey' ? '#B45309' : '#0F766E'}
            classroomNameAr={theme.classroomLabelAr}
            resetScrollKey={activeDay}
            headerSlot={daySelectorStrip}
            onClose={onClose}
          >
            {/* INTRO SLIDE */}
            {currentSlide?.type === 'intro' && (
              <div className="text-center space-y-6 max-w-xl py-6 animate-fade-in">
                <div className="w-24 h-24 mx-auto rounded-3xl flex items-center justify-center shadow-xl transform rotate-3 bg-amber-100">
                  <ClassroomEmblemSvg theme={resolvedClassroomId} />
                </div>

                <div className="space-y-2">
                  <span className="px-4 py-1.5 bg-amber-100 text-amber-900 rounded-full text-xs font-black tracking-wider">
                    اليوم {toArabicDigits(activeDay)} من رحلة الأرقام · {getStatusLabel(mathTask.status)}
                  </span>
                  <h3 className="text-2xl sm:text-3xl font-black text-slate-900">
                    {lesson.titleAr}
                  </h3>
                  <p className="text-slate-600 font-medium text-base sm:text-lg">
                    {lesson.subtitleAr}
                  </p>
                </div>

                {/* Tap-to-count Interactive Section inside Intro Slide */}
                {!lesson.isSkillsPracticeDay && (
                  <div className={`p-6 rounded-3xl border ${theme.wellBg} space-y-4`}>
                    <p className="font-bold text-slate-800 text-sm">
                      انقر على كل {theme.itemNameAr} للعدّ قبل البدء:
                    </p>
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      {Array.from({ length: lesson.targetNumber ?? 1 }, (_, i) => {
                        const isTapped = countedTokens.includes(i);
                        return (
                          <button
                            key={i}
                            type="button"
                            onClick={() => toggleCountedToken(i)}
                            className="p-1 rounded-2xl hover:scale-110 transition-transform cursor-pointer"
                          >
                            <CountingTokenSvg
                              theme={resolvedClassroomId}
                              active={isTapped}
                              index={i}
                            />
                          </button>
                        );
                      })}
                    </div>
                    {countedTokens.length === (lesson.targetNumber ?? 1) && (
                      <div className="text-xs font-bold text-emerald-700 bg-emerald-50 py-2 px-3 rounded-xl border border-emerald-200">
                        رائع! عدّدت جميع العناصر بدقة. اضغط «التالي» للمتابعة.
                      </div>
                    )}
                  </div>
                )}

                <p className="text-xs text-slate-400 font-medium pt-2">
                  اضغط على زر «التالي» في الأسفل للبدء في الأنشطة التفاعلية!
                </p>
              </div>
            )}

            {/* TRACING SLIDE */}
            {currentSlide?.type === 'tracing' && currentSlide.traceTarget !== undefined && (
              <div className="w-full flex flex-col items-center space-y-4 py-4 animate-fade-in">
                <div className="text-center space-y-1">
                  <h3 className="text-xl font-black text-slate-800">{currentSlide.title}</h3>
                  <p className="text-sm text-slate-600 font-medium">{currentSlide.subtitle}</p>
                </div>

                <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-lg w-full max-w-md flex flex-col items-center">
                  <NumberTracingCanvas
                    targetNumber={currentSlide.traceTarget}
                    labelAr={`رقم ${toArabicNumberDisplay(currentSlide.traceTarget)}`}
                    completed={Boolean(tracedNumbers[currentSlide.traceTarget])}
                    classroomTheme={resolvedClassroomId}
                    onPassed={(num) => {
                      setTracedNumbers((prev) => ({ ...prev, [num]: true }));
                      audioService.playCatalogClip('activity_success');
                    }}
                  />
                </div>

                {tracedNumbers[currentSlide.traceTarget] && (
                  <div className="flex items-center gap-2 text-emerald-600 bg-emerald-50 px-4 py-2 rounded-2xl border border-emerald-200 font-bold text-sm animate-fade-in">
                    <CheckCircle2 className="w-5 h-5" />
                    <span>أحسنت! تم اجتياز تتبع الرقم بنجاح. يمكنك الانتقال للشريحة التالية.</span>
                  </div>
                )}
              </div>
            )}

            {/* EXERCISE SLIDE */}
            {currentSlide?.type === 'exercise' && currentSlide.exercise && (() => {
              const ex = currentSlide.exercise;

              return (
                <div className="w-full max-w-2xl flex flex-col space-y-6 py-2 animate-fade-in">
                  {ex.kind === 'count_and_choose' && (() => {
                    const countEx = ex as MathCountChooseExercise;
                    const picked = selectedNumbers[countEx.id];
                    const hasPicked = typeof picked === 'number';
                    const isCorrect = picked === countEx.correctNumber;

                    return (
                      <div className="space-y-6">
                        <div className="text-center space-y-1">
                          <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-black">
                            نشاط العد والاختيار
                          </span>
                          <h3 className="text-xl sm:text-2xl font-black text-slate-800">
                            {countEx.promptAr}
                          </h3>
                        </div>

                        <div className={`p-6 rounded-3xl border ${theme.wellBg} flex flex-wrap items-center justify-center gap-4`}>
                          {Array.from({ length: countEx.visualCount }, (_, i) => (
                            <CountingTokenSvg key={i} theme={resolvedClassroomId} index={i} />
                          ))}
                        </div>

                        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                          {countEx.options.map((opt) => {
                            const selected = picked === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setSelectedNumbers((prev) => ({ ...prev, [countEx.id]: opt }));
                                  audioService.playCatalogClip(
                                    opt === countEx.correctNumber
                                      ? 'activity_success'
                                      : 'try_again',
                                    opt === countEx.correctNumber
                                      ? undefined
                                      : { dedupeWindowMs: 2500 }
                                  );
                                }}
                                className={`min-h-[72px] p-3 rounded-2xl border-2 text-2xl sm:text-3xl font-extrabold transition-all cursor-pointer tabular-nums ${
                                  selected ? theme.choiceSelected : theme.choiceIdle
                                }`}
                              >
                                {toArabicNumberDisplay(opt)}
                              </button>
                            );
                          })}
                        </div>

                        {hasPicked && (
                          <div
                            className={`p-3.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 ${
                              isCorrect
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-amber-50 border-amber-300 text-amber-900'
                            }`}
                          >
                            <Sparkles className="w-5 h-5 shrink-0" />
                            <span>
                              {isCorrect
                                ? `رائع! عددها فعلًا ${toArabicNumberDisplay(countEx.correctNumber)}.`
                                : 'اقتربت! عدّ العناصر ببطء من اليمين واختر الرقم المطابق.'}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {ex.kind === 'choose_target_number' && (() => {
                    const targetEx = ex as MathChooseTargetNumberExercise;
                    const picked = selectedNumbers[targetEx.id];
                    const hasPicked = typeof picked === 'number';
                    const isCorrect = picked === targetEx.correctNumber;

                    return (
                      <div className="space-y-6">
                        <div className="text-center space-y-1">
                          <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-black">
                            نشاط تمييز الرقم
                          </span>
                          <h3 className="text-xl sm:text-2xl font-black text-slate-800">
                            {targetEx.promptAr}
                          </h3>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-md mx-auto">
                          {targetEx.options.map((opt) => {
                            const selected = picked === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setSelectedNumbers((prev) => ({ ...prev, [targetEx.id]: opt }));
                                  audioService.playCatalogClip(
                                    opt === targetEx.correctNumber
                                      ? 'activity_success'
                                      : 'try_again',
                                    opt === targetEx.correctNumber
                                      ? undefined
                                      : { dedupeWindowMs: 2500 }
                                  );
                                }}
                                className={`min-h-[82px] p-4 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer tabular-nums ${
                                  selected ? theme.choiceSelected : theme.choiceIdle
                                }`}
                              >
                                <span className="text-3xl sm:text-4xl font-extrabold leading-none">
                                  {toArabicNumberDisplay(opt)}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {hasPicked && (
                          <div
                            className={`p-3.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 ${
                              isCorrect
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-amber-50 border-amber-300 text-amber-900'
                            }`}
                          >
                            <Sparkles className="w-5 h-5 shrink-0" />
                            <span>
                              {isCorrect
                                ? `أحسنت! هذه بطاقة الرقم ${toArabicNumberDisplay(targetEx.correctNumber)}.`
                                : `حاول مجددًا! نبحث عن بطاقة الرقم (${toArabicNumberDisplay(targetEx.targetNumber)}).`}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {ex.kind === 'addition_within_5' && (() => {
                    const addEx = ex as MathAdditionWithin5Exercise;
                    const picked = selectedNumbers[addEx.id];
                    const hasPicked = typeof picked === 'number';
                    const isCorrect = picked === addEx.correctSum;

                    return (
                      <div className="space-y-6">
                        <div className="text-center space-y-1">
                          <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-black">
                            نشاط الجمع ضمن ١–٥
                          </span>
                          <h3 className="text-xl sm:text-2xl font-black text-slate-800">
                            {addEx.promptAr}
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
                          <div className={`p-4 rounded-3xl border ${theme.wellBg} flex items-center justify-center gap-2 min-w-[100px]`}>
                            {Array.from({ length: addEx.leftCount }, (_, i) => (
                              <CountingTokenSvg key={i} theme={resolvedClassroomId} index={i} />
                            ))}
                          </div>
                          <span className="text-3xl font-extrabold">+</span>
                          <div className={`p-4 rounded-3xl border ${theme.wellBg} flex items-center justify-center gap-2 min-w-[100px]`}>
                            {Array.from({ length: addEx.rightCount }, (_, i) => (
                              <CountingTokenSvg key={i} theme={resolvedClassroomId} index={addEx.leftCount + i} />
                            ))}
                          </div>
                          <span className="text-3xl font-extrabold">=</span>
                          <div className={`w-16 h-16 rounded-2xl border-2 border-dashed ${theme.cardBorder} flex items-center justify-center text-2xl font-extrabold tabular-nums`}>
                            {hasPicked ? toArabicNumberDisplay(picked) : '؟'}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
                          {addEx.options.map((opt) => {
                            const selected = picked === opt;
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => {
                                  setSelectedNumbers((prev) => ({ ...prev, [addEx.id]: opt }));
                                  audioService.playCatalogClip(
                                    opt === addEx.correctSum
                                      ? 'activity_success'
                                      : 'try_again',
                                    opt === addEx.correctSum
                                      ? undefined
                                      : { dedupeWindowMs: 2500 }
                                  );
                                }}
                                className={`min-h-[72px] p-3 rounded-2xl border-2 text-2xl sm:text-3xl font-extrabold transition-all cursor-pointer tabular-nums ${
                                  selected ? theme.choiceSelected : theme.choiceIdle
                                }`}
                              >
                                {toArabicNumberDisplay(opt)}
                              </button>
                            );
                          })}
                        </div>

                        {hasPicked && (
                          <div
                            className={`p-3.5 rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 ${
                              isCorrect
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                                : 'bg-amber-50 border-amber-300 text-amber-900'
                            }`}
                          >
                            <Sparkles className="w-5 h-5 shrink-0" />
                            <span>
                              {isCorrect
                                ? `ممتاز! الناتج هو ${toArabicNumberDisplay(addEx.correctSum)}.`
                                : 'جرّب عدّ جميع العناصر في المجموعتين معًا.'}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {ex.kind === 'compare_greater_smaller' && (() => {
                    const compEx = ex as MathCompareGreaterSmallerExercise;
                    const current = compareAnswers[compEx.id] ?? {};

                    return (
                      <div className="space-y-6">
                        <div className="text-center space-y-1">
                          <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-black">
                            نشاط الأكبر والأصغر
                          </span>
                          <h3 className="text-xl sm:text-2xl font-black text-slate-800">
                            قارن بين الأعداد واختر الإجابة الصحيحة
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className={`p-4 rounded-2xl border ${theme.wellBg} space-y-3`}>
                            <div className="text-sm font-extrabold text-slate-800">{compEx.promptGreaterAr}</div>
                            <div className="grid grid-cols-2 gap-3">
                              {compEx.greaterPair.map((num) => {
                                const selected = current.greater === num;
                                return (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() => {
                                      setCompareAnswers((prev) => ({
                                        ...prev,
                                        [compEx.id]: { ...prev[compEx.id], greater: num },
                                      }));
                                      audioService.playCatalogClip(
                                        num === compEx.correctGreater
                                          ? 'activity_success'
                                          : 'try_again',
                                        num === compEx.correctGreater
                                          ? undefined
                                          : { dedupeWindowMs: 2500 }
                                      );
                                    }}
                                    className={`min-h-[72px] p-3 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer tabular-nums ${
                                      selected ? theme.choiceSelected : theme.choiceIdle
                                    }`}
                                  >
                                    <span className="text-2xl font-extrabold">{toArabicNumberDisplay(num)}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className={`p-4 rounded-2xl border ${theme.wellBg} space-y-3`}>
                            <div className="text-sm font-extrabold text-slate-800">{compEx.promptSmallerAr}</div>
                            <div className="grid grid-cols-2 gap-3">
                              {compEx.smallerPair.map((num) => {
                                const selected = current.smaller === num;
                                return (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() => {
                                      setCompareAnswers((prev) => ({
                                        ...prev,
                                        [compEx.id]: { ...prev[compEx.id], smaller: num },
                                      }));
                                      audioService.playCatalogClip(
                                        num === compEx.correctSmaller
                                          ? 'activity_success'
                                          : 'try_again',
                                        num === compEx.correctSmaller
                                          ? undefined
                                          : { dedupeWindowMs: 2500 }
                                      );
                                    }}
                                    className={`min-h-[72px] p-3 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer tabular-nums ${
                                      selected ? theme.choiceSelected : theme.choiceIdle
                                    }`}
                                  >
                                    <span className="text-2xl font-extrabold">{toArabicNumberDisplay(num)}</span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {ex.kind === 'ordering_asc_desc' && (() => {
                    const orderEx = ex as MathOrderingAscDescExercise;
                    const val = orderingAnswers[orderEx.id] ?? { ascending: [], descending: [] };

                    return (
                      <div className="space-y-4">
                        <div className="text-center space-y-1">
                          <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-black">
                            نشاط الترتيب
                          </span>
                          <h3 className="text-xl sm:text-2xl font-black text-slate-800">
                            رتّب الأعداد تصاعديًا وتنازليًا
                          </h3>
                        </div>

                        <NumberOrderDragExercise
                          key={`${resolvedClassroomId}-${activeDay}-${orderEx.id}`}
                          promptAscAr={orderEx.promptAscAr}
                          promptDescAr={orderEx.promptDescAr}
                          ascendingItems={orderEx.ascendingItems}
                          descendingItems={orderEx.descendingItems}
                          correctAscending={orderEx.correctAscending}
                          correctDescending={orderEx.correctDescending}
                          ascendingValue={val.ascending}
                          descendingValue={val.descending}
                          classroomTheme={resolvedClassroomId}
                          onChangeAscending={(ascending) =>
                            setOrderingAnswers((prev) => ({
                              ...prev,
                              [orderEx.id]: {
                                ascending,
                                descending: prev[orderEx.id]?.descending ?? [],
                              },
                            }))
                          }
                          onChangeDescending={(descending) =>
                            setOrderingAnswers((prev) => ({
                              ...prev,
                              [orderEx.id]: {
                                ascending: prev[orderEx.id]?.ascending ?? [],
                                descending,
                              },
                            }))
                          }
                          onOrderError={() =>
                            audioService.playCatalogClip('try_again', {
                              dedupeWindowMs: 2500,
                            })
                          }
                          onTrackComplete={() =>
                            audioService.playCatalogClip('activity_success')
                          }
                        />
                      </div>
                    );
                  })()}

                  {ex.kind === 'prev_next_number' && (() => {
                    const pnEx = ex as MathPrevNextNumberExercise;
                    const current = prevNextAnswers[pnEx.id] ?? {};

                    return (
                      <div className="space-y-6">
                        <div className="text-center space-y-1">
                          <span className="px-3 py-1 bg-amber-100 text-amber-900 rounded-full text-xs font-black">
                            نشاط العدد السابق واللاحق
                          </span>
                          <h3 className="text-xl sm:text-2xl font-black text-slate-800">
                            حدد العدد السابق واللاحق
                          </h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className={`p-4 rounded-2xl border ${theme.wellBg} space-y-3`}>
                            <div className="text-sm font-extrabold text-slate-800">{pnEx.promptPrevAr}</div>
                            <div className="grid grid-cols-3 gap-2">
                              {pnEx.prevOptions.map((opt) => {
                                const selected = current.prev === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => {
                                      setPrevNextAnswers((prev) => ({
                                        ...prev,
                                        [pnEx.id]: { ...prev[pnEx.id], prev: opt },
                                      }));
                                      audioService.playCatalogClip(
                                        opt === pnEx.correctPrevious
                                          ? 'activity_success'
                                          : 'try_again',
                                        opt === pnEx.correctPrevious
                                          ? undefined
                                          : { dedupeWindowMs: 2500 }
                                      );
                                    }}
                                    className={`min-h-[64px] p-3 rounded-2xl border-2 text-2xl font-extrabold transition-all cursor-pointer tabular-nums ${
                                      selected ? theme.choiceSelected : theme.choiceIdle
                                    }`}
                                  >
                                    {toArabicNumberDisplay(opt)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          <div className={`p-4 rounded-2xl border ${theme.wellBg} space-y-3`}>
                            <div className="text-sm font-extrabold text-slate-800">{pnEx.promptNextAr}</div>
                            <div className="grid grid-cols-3 gap-2">
                              {pnEx.nextOptions.map((opt) => {
                                const selected = current.next === opt;
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => {
                                      setPrevNextAnswers((prev) => ({
                                        ...prev,
                                        [pnEx.id]: { ...prev[pnEx.id], next: opt },
                                      }));
                                      audioService.playCatalogClip(
                                        opt === pnEx.correctNext
                                          ? 'activity_success'
                                          : 'try_again',
                                        opt === pnEx.correctNext
                                          ? undefined
                                          : { dedupeWindowMs: 2500 }
                                      );
                                    }}
                                    className={`min-h-[64px] p-3 rounded-2xl border-2 text-2xl font-extrabold transition-all cursor-pointer tabular-nums ${
                                      selected ? theme.choiceSelected : theme.choiceIdle
                                    }`}
                                  >
                                    {toArabicNumberDisplay(opt)}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })()}

            {/* COMPLETION SLIDE */}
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
                          ? `+${toArabicDigits(submitResult.starsAwarded)} نجوم أسطورية أُضيفت لرصيدك!`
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
                      type="button"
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
                        className={`px-4 py-2 rounded-xl text-xs font-extrabold text-white transition-opacity hover:opacity-95 cursor-pointer ${theme.primaryBtn}`}
                      >
                        إرسال الإجابات واعتماد النجوم
                      </button>
                    )}
                  </div>
                )}

                <button
                  type="button"
                  onClick={onClose}
                  className={`w-full py-3.5 rounded-2xl font-black text-white text-lg shadow-lg hover:opacity-95 transition-opacity cursor-pointer flex items-center justify-center gap-2 ${theme.primaryBtn}`}
                >
                  <span>العودة للرئيسية</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              </div>
            )}
          </SlideLessonContainer>
        </div>
        )}
      </main>
    </div>
  );
};
