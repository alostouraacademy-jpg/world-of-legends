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
} from 'lucide-react';
import {
  getStaffForAssignment,
  toArabicDigits,
} from '../data/academyData';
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

export interface YoungLearnersMathLessonViewProps {
  student: StudentRecord;
  classroomId?: MathClassroomThemeId;
  teacher?: TeacherUserSummary;
  dayIndex?: number;
  onSelectDay: (day: number) => void | Promise<void>;
  onClose: () => void;
  onSubmitAutoTask?: (
    subjectId: 'english' | 'math',
    answer: MathAutoAnswerPayload
  ) => Promise<AutoTaskSubmitResponse>;
}

type IntroStage = 'learn' | 'trace' | 'exercises';

function getStatusLabel(status?: string): string {
  switch (status) {
    case 'auto_approved':
      return 'مكتمل تلقائيًا';
    case 'teacher_approved':
      return 'معتمد من المعلمة';
    case 'pending_review':
      return 'قيد المراجعة';
    default:
      return 'متاح للتعلّم';
  }
}

/**
 * Custom classroom educational SVG counting token:
 * Honey classroom shows a golden honey drop & bee sparkle;
 * Ocean classroom shows a friendly turquoise fish / sea pearl.
 */
const CountingTokenSvg: React.FC<{
  theme: MathClassroomThemeId;
  active?: boolean;
  index: number;
}> = ({ theme, active = false, index }) => {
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
          d="M32 6 C32 6 50 26 50 40 C50 50.5 41.9 58 32 58 C22.1 58 14 50.5 14 40 C14 26 32 6 32 6 Z"
          fill={active ? '#D97706' : '#F59E0B'}
          stroke="#78350F"
          strokeWidth="2.5"
        />
        <ellipse cx="26" cy="34" rx="4" ry="8" fill="#FEF3C7" opacity="0.7" />
        <text
          x="32"
          y="46"
          textAnchor="middle"
          fill="#451A03"
          fontSize="16"
          fontWeight="800"
        >
          {toArabicNumberDisplay(index + 1)}
        </text>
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
        d="M44 32 C44 22 33 16 22 18 C13 20 8 27 8 32 C8 37 13 44 22 46 C33 48 44 42 44 32 Z"
        fill={active ? '#0284C7' : '#06B6D4'}
        stroke="#0C4A6E"
        strokeWidth="2.5"
      />
      <polygon
        points="43,32 56,21 56,43"
        fill={active ? '#0369A1' : '#0891B2'}
        stroke="#0C4A6E"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <circle cx="17" cy="29" r="2.8" fill="#FFFFFF" />
      <circle cx="16.5" cy="29" r="1.4" fill="#082F49" />
      <text
        x="29"
        y="37"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="15"
        fontWeight="800"
      >
        {toArabicNumberDisplay(index + 1)}
      </text>
    </svg>
  );
};

const ClassroomEmblemSvg: React.FC<{ theme: MathClassroomThemeId }> = ({
  theme,
}) => {
  if (theme === 'honey') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 shrink-0" aria-hidden="true">
        <polygon
          points="32,4 56,18 56,46 32,60 8,46 8,18"
          fill="#F59E0B"
          fillOpacity="0.28"
          stroke="#FDE68A"
          strokeWidth="2.5"
        />
        <polygon
          points="32,14 47,23 47,41 32,50 17,41 17,23"
          fill="#FBBF24"
          fillOpacity="0.45"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="w-12 h-12 shrink-0" aria-hidden="true">
      <circle
        cx="32"
        cy="32"
        r="26"
        fill="#22D3EE"
        fillOpacity="0.22"
        stroke="#A5F3FC"
        strokeWidth="2.5"
      />
      <path
        d="M12 34 Q22 25 32 34 T52 34"
        fill="none"
        stroke="#ECFEFF"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M16 44 Q24 37 32 44 T48 44"
        fill="none"
        stroke="#A5F3FC"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
};

/**
 * Pure local preview evaluator for Phase 2 UI feedback when server submit callback is not yet connected.
 */
export function evaluateLocalMathExercisesPreview(
  lesson: ClassroomMathDayLesson,
  submissions: readonly YoungLearnersMathExerciseSubmission[]
): { allCorrect: boolean; feedbackAr: string } {
  const byId = new Map(submissions.map((s) => [s.id, s]));

  for (const ex of lesson.exercises) {
    const sub = byId.get(ex.id);
    if (!sub || sub.kind !== ex.kind) {
      return {
        allCorrect: false,
        feedbackAr: 'أكمل جميع التمارين المطلوبة ثم اضغط تحقق.',
      };
    }

    if (ex.kind === 'count_and_choose' && sub.kind === 'count_and_choose') {
      if (sub.selectedNumber !== ex.correctNumber) {
        return {
          allCorrect: false,
          feedbackAr: 'راجع تمرين العدّ بعناية — تقدر تعدّ العناصر مرة أخرى!',
        };
      }
    } else if (
      ex.kind === 'choose_target_number' &&
      sub.kind === 'choose_target_number'
    ) {
      if (sub.selectedNumber !== ex.correctNumber) {
        return {
          allCorrect: false,
          feedbackAr: 'تأكد من بطاقة الرقم المطلوب في تمرين الاختيار.',
        };
      }
    } else if (
      ex.kind === 'addition_within_5' &&
      sub.kind === 'addition_within_5'
    ) {
      if (sub.selectedNumber !== ex.correctSum) {
        return {
          allCorrect: false,
          feedbackAr: 'عدّ المجموعتين معًا بهدوء ثم اختر ناتج الجمع الصحيح.',
        };
      }
    } else if (
      ex.kind === 'compare_greater_smaller' &&
      sub.kind === 'compare_greater_smaller'
    ) {
      if (
        sub.greaterNumber !== ex.correctGreater ||
        sub.smallerNumber !== ex.correctSmaller
      ) {
        return {
          allCorrect: false,
          feedbackAr: 'تحقق من اختيار العدد الأكبر والعدد الأصغر في المقارنة.',
        };
      }
    } else if (
      ex.kind === 'ordering_asc_desc' &&
      sub.kind === 'ordering_asc_desc'
    ) {
      const ascOk =
        sub.ascending.length === ex.correctAscending.length &&
        ex.correctAscending.every((v, i) => sub.ascending[i] === v);
      const descOk =
        sub.descending.length === ex.correctDescending.length &&
        ex.correctDescending.every((v, i) => sub.descending[i] === v);
      if (!ascOk || !descOk) {
        return {
          allCorrect: false,
          feedbackAr: 'أكمل الترتيب التصاعدي والتنازلي بشكل صحيح.',
        };
      }
    } else if (
      ex.kind === 'prev_next_number' &&
      sub.kind === 'prev_next_number'
    ) {
      if (
        sub.previousNumber !== ex.correctPrevious ||
        sub.nextNumber !== ex.correctNext
      ) {
        return {
          allCorrect: false,
          feedbackAr: 'راجع خط الأعداد (١–٥) لاختيار العدد السابق واللاحق.',
        };
      }
    }
  }

  return {
    allCorrect: true,
    feedbackAr:
      'أحسنت يا بطل الأرقام! جميع إجاباتك صحيحة (معاينة واجهة المرحلة الثانية — سيتم ربط الحفظ والنجوم بالخادم في المرحلة الثالثة).',
  };
}

export const YoungLearnersMathLessonView: React.FC<
  YoungLearnersMathLessonViewProps
> = ({
  student,
  classroomId: explicitClassroomId,
  teacher,
  dayIndex: explicitDayIndex,
  onSelectDay,
  onClose,
  onSubmitAutoTask,
}) => {
  // Always enforce the trusted authenticated student's classroomId when present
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

  const curriculum = useMemo(
    () => getMathCurriculumForClassroom(resolvedClassroomId),
    [resolvedClassroomId]
  );
  const lesson = useMemo(
    () => getMathDayLesson(resolvedClassroomId, dayIndex),
    [resolvedClassroomId, dayIndex]
  );

  const dayProgress = student.days[dayIndex];
  const mathTask = dayProgress?.math ?? { status: 'not_started' };
  const isAlreadyApproved =
    mathTask.status === 'auto_approved' ||
    mathTask.status === 'teacher_approved';

  const requiresTracing = lesson.writingPractice.enabled;
  const traceTargetNumber =
    lesson.writingPractice.targetNumber ?? lesson.targetNumber ?? 1;

  const [stage, setStage] = useState<IntroStage>('learn');
  const [tracedNumbers, setTracedNumbers] = useState<Record<number, boolean>>(
    {}
  );
  const [countedTokens, setCountedTokens] = useState<number[]>([]);

  // Exercise answers keyed by exercise id
  const [selectedNumbers, setSelectedNumbers] = useState<
    Record<string, number>
  >({});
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
    message: string;
  } | null>(null);

  // Reset local exercise state whenever classroom or day changes
  useEffect(() => {
    setStage('learn');
    setTracedNumbers({});
    setCountedTokens([]);
    setSelectedNumbers({});
    setCompareAnswers({});
    setOrderingAnswers({});
    setPrevNextAnswers({});
    setSubmitError(null);
    setSubmitResult(null);
  }, [dayIndex, resolvedClassroomId]);

  const tracingComplete = !requiresTracing || Boolean(tracedNumbers[traceTargetNumber]);

  const handleStageSelect = (nextStage: IntroStage) => {
    if (nextStage === 'exercises' && !tracingComplete) return;
    setStage(nextStage);
  };

  const toggleCountedToken = (idx: number) => {
    setCountedTokens((prev) =>
      prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx]
    );
  };

  const isAllExercisesFilled = useMemo(() => {
    for (const ex of lesson.exercises) {
      if (
        ex.kind === 'count_and_choose' ||
        ex.kind === 'choose_target_number' ||
        ex.kind === 'addition_within_5'
      ) {
        if (typeof selectedNumbers[ex.id] !== 'number') return false;
      } else if (ex.kind === 'compare_greater_smaller') {
        const ans = compareAnswers[ex.id];
        if (
          typeof ans?.greater !== 'number' ||
          typeof ans?.smaller !== 'number'
        ) {
          return false;
        }
      } else if (ex.kind === 'ordering_asc_desc') {
        const ans = orderingAnswers[ex.id];
        if (
          !ans ||
          ans.ascending.length !== ex.correctAscending.length ||
          ans.descending.length !== ex.correctDescending.length
        ) {
          return false;
        }
      } else if (ex.kind === 'prev_next_number') {
        const ans = prevNextAnswers[ex.id];
        if (typeof ans?.prev !== 'number' || typeof ans?.next !== 'number') {
          return false;
        }
      }
    }
    return true;
  }, [
    compareAnswers,
    lesson.exercises,
    orderingAnswers,
    prevNextAnswers,
    selectedNumbers,
  ]);

  const buildStructuredSubmission = (): YoungLearnersMathExerciseSubmission[] => {
    const out: YoungLearnersMathExerciseSubmission[] = [];
    for (const ex of lesson.exercises) {
      if (ex.kind === 'count_and_choose') {
        out.push({
          id: ex.id,
          kind: 'count_and_choose',
          selectedNumber: selectedNumbers[ex.id] ?? 0,
        });
      } else if (ex.kind === 'choose_target_number') {
        out.push({
          id: ex.id,
          kind: 'choose_target_number',
          selectedNumber: selectedNumbers[ex.id] ?? 0,
        });
      } else if (ex.kind === 'addition_within_5') {
        out.push({
          id: ex.id,
          kind: 'addition_within_5',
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
    if (submitInFlightRef.current || isSubmitting) return;
    if (requiresTracing && !tracingComplete) return;
    if (!isAllExercisesFilled) return;

    const exercises = buildStructuredSubmission();
    setSubmitError(null);
    setSubmitResult(null);

    if (!onSubmitAutoTask) {
      const preview = evaluateLocalMathExercisesPreview(lesson, exercises);
      setSubmitResult({
        ok: preview.allCorrect,
        message: preview.feedbackAr,
      });
      return;
    }

    submitInFlightRef.current = true;
    setIsSubmitting(true);
    try {
      const res = await onSubmitAutoTask('math', {
        mode: 'young_math_v1',
        exercises,
      });
      setSubmitResult({
        ok: res.approved,
        message: res.approved
          ? res.starsAwarded > 0
            ? `${res.feedback} (+${toArabicDigits(res.starsAwarded)} نجوم)`
            : `${res.feedback} (مكتمل مسبقًا — دون تكرار النجوم)`
          : res.feedback,
      });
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

  const renderCountChooseExercise = (
    ex: MathCountChooseExercise,
    idx: number
  ) => {
    const picked = selectedNumbers[ex.id];
    const hasPicked = typeof picked === 'number';
    const isCorrect = picked === ex.correctNumber;

    return (
      <section
        key={ex.id}
        data-testid={`math-exercise-${ex.id}`}
        className={`${theme.cardBg} rounded-3xl p-5 sm:p-7 border ${theme.cardBorder} shadow-xs space-y-5`}
      >
        <div className="space-y-1">
          <h3 className={`text-lg sm:text-xl font-extrabold ${theme.accentText}`}>
            التمرين {toArabicNumberDisplay(idx + 1)}: عدّ واختر الرقم الصحيح
          </h3>
          <p className="text-sm sm:text-base font-bold text-slate-800">
            {ex.promptAr}
          </p>
        </div>

        <div
          className={`p-5 rounded-3xl border ${theme.wellBg} flex flex-wrap items-center justify-center gap-4`}
        >
          {Array.from({ length: ex.visualCount }, (_, i) => (
            <CountingTokenSvg key={i} theme={resolvedClassroomId} index={i} />
          ))}
        </div>

        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
          {ex.options.map((opt) => {
            const selected = picked === opt;
            return (
              <button
                key={opt}
                type="button"
                data-choice-number={opt}
                onClick={() =>
                  setSelectedNumbers((prev) => ({ ...prev, [ex.id]: opt }))
                }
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
            role="status"
            data-testid={`feedback-${ex.id}`}
            className={`p-3 rounded-2xl border text-sm font-bold flex items-center gap-2 ${
              isCorrect
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              {isCorrect
                ? `رائع! عددها فعلًا ${toArabicNumberDisplay(ex.correctNumber)}.`
                : 'اقتربت! عدّ العناصر ببطء من اليمين واختر الرقم المطابق.'}
            </span>
          </div>
        )}
      </section>
    );
  };

  const renderChooseTargetExercise = (
    ex: MathChooseTargetNumberExercise,
    idx: number
  ) => {
    const picked = selectedNumbers[ex.id];
    const hasPicked = typeof picked === 'number';
    const isCorrect = picked === ex.correctNumber;

    return (
      <section
        key={ex.id}
        data-testid={`math-exercise-${ex.id}`}
        className={`${theme.cardBg} rounded-3xl p-5 sm:p-7 border ${theme.cardBorder} shadow-xs space-y-5`}
      >
        <div className="space-y-1">
          <h3 className={`text-lg sm:text-xl font-extrabold ${theme.accentText}`}>
            التمرين {toArabicNumberDisplay(idx + 1)}: تمييز الرقم
          </h3>
          <p className="text-sm sm:text-base font-bold text-slate-800">
            {ex.promptAr}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ex.options.map((opt) => {
            const selected = picked === opt;
            return (
              <button
                key={opt}
                type="button"
                data-choice-number={opt}
                onClick={() =>
                  setSelectedNumbers((prev) => ({ ...prev, [ex.id]: opt }))
                }
                className={`min-h-[82px] p-4 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all cursor-pointer tabular-nums ${
                  selected ? theme.choiceSelected : theme.choiceIdle
                }`}
              >
                <span className="text-3xl sm:text-4xl font-extrabold leading-none">
                  {toArabicNumberDisplay(opt)}
                </span>
                <span className="text-xs font-bold opacity-75">({opt})</span>
              </button>
            );
          })}
        </div>

        {hasPicked && (
          <div
            role="status"
            data-testid={`feedback-${ex.id}`}
            className={`p-3 rounded-2xl border text-sm font-bold flex items-center gap-2 ${
              isCorrect
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              {isCorrect
                ? `أحسنت! هذه بطاقة الرقم ${toArabicNumberDisplay(ex.correctNumber)}.`
                : `حاول مجددًا! نبحث عن بطاقة الرقم (${toArabicNumberDisplay(ex.targetNumber)}).`}
            </span>
          </div>
        )}
      </section>
    );
  };

  const renderAdditionExercise = (ex: MathAdditionWithin5Exercise) => {
    const picked = selectedNumbers[ex.id];
    const hasPicked = typeof picked === 'number';
    const isCorrect = picked === ex.correctSum;

    return (
      <section
        key={ex.id}
        data-testid={`math-exercise-${ex.id}`}
        className={`${theme.cardBg} rounded-3xl p-5 sm:p-7 border ${theme.cardBorder} shadow-xs space-y-5`}
      >
        <div className="space-y-1">
          <h3 className={`text-lg sm:text-xl font-extrabold ${theme.accentText}`}>
            المهارة ١: الجمع ضمن ١–٥
          </h3>
          <p className="text-sm sm:text-base font-bold text-slate-800">
            {ex.promptAr}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-5">
          <div
            className={`p-4 rounded-3xl border ${theme.wellBg} flex items-center justify-center gap-2 min-w-[130px] min-h-[86px]`}
          >
            {Array.from({ length: ex.leftCount }, (_, i) => (
              <CountingTokenSvg key={i} theme={resolvedClassroomId} index={i} />
            ))}
          </div>

          <span
            className={`text-3xl font-extrabold ${theme.accentText} select-none`}
            aria-label="زائد"
          >
            +
          </span>

          <div
            className={`p-4 rounded-3xl border ${theme.wellBg} flex items-center justify-center gap-2 min-w-[130px] min-h-[86px]`}
          >
            {Array.from({ length: ex.rightCount }, (_, i) => (
              <CountingTokenSvg
                key={i}
                theme={resolvedClassroomId}
                index={ex.leftCount + i}
              />
            ))}
          </div>

          <span
            className={`text-3xl font-extrabold ${theme.accentText} select-none`}
            aria-label="يساوي"
          >
            =
          </span>

          <div
            className={`w-16 h-16 rounded-2xl border-2 border-dashed ${theme.cardBorder} flex items-center justify-center text-2xl font-extrabold ${theme.accentText} tabular-nums`}
          >
            {hasPicked ? toArabicNumberDisplay(picked) : '؟'}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
          {ex.options.map((opt) => {
            const selected = picked === opt;
            return (
              <button
                key={opt}
                type="button"
                data-choice-number={opt}
                onClick={() =>
                  setSelectedNumbers((prev) => ({ ...prev, [ex.id]: opt }))
                }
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
            role="status"
            data-testid={`feedback-${ex.id}`}
            className={`p-3 rounded-2xl border text-sm font-bold flex items-center gap-2 ${
              isCorrect
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              {isCorrect
                ? `ممتاز! ${toArabicNumberDisplay(ex.leftCount)} + ${toArabicNumberDisplay(ex.rightCount)} = ${toArabicNumberDisplay(ex.correctSum)}.`
                : 'جرّب عدّ جميع العناصر في المجموعتين معًا ثم اختر الناتج الصحيح.'}
            </span>
          </div>
        )}
      </section>
    );
  };

  const renderCompareExercise = (ex: MathCompareGreaterSmallerExercise) => {
    const current = compareAnswers[ex.id] ?? {};
    const greaterOk =
      typeof current.greater === 'number' &&
      current.greater === ex.correctGreater;
    const smallerOk =
      typeof current.smaller === 'number' &&
      current.smaller === ex.correctSmaller;

    return (
      <section
        key={ex.id}
        data-testid={`math-exercise-${ex.id}`}
        className={`${theme.cardBg} rounded-3xl p-5 sm:p-7 border ${theme.cardBorder} shadow-xs space-y-5`}
      >
        <div className="space-y-1">
          <h3 className={`text-lg sm:text-xl font-extrabold ${theme.accentText}`}>
            المهارة ٢: الأكبر والأصغر
          </h3>
          <p className="text-sm text-slate-600">
            قارن بين العددين باستخدام النقاط المساعدة ثم اختر الإجابة الصحيحة.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Greater Sub-task */}
          <div className={`p-4 rounded-2xl border ${theme.wellBg} space-y-3`}>
            <div className={`text-sm sm:text-base font-extrabold ${theme.accentText}`}>
              {ex.promptGreaterAr}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {ex.greaterPair.map((num) => {
                const selected = current.greater === num;
                return (
                  <button
                    key={num}
                    type="button"
                    data-compare-greater={num}
                    onClick={() =>
                      setCompareAnswers((prev) => ({
                        ...prev,
                        [ex.id]: { ...prev[ex.id], greater: num },
                      }))
                    }
                    className={`min-h-[84px] p-3 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer tabular-nums ${
                      selected ? theme.choiceSelected : theme.choiceIdle
                    }`}
                  >
                    <span className="text-3xl font-extrabold leading-none">
                      {toArabicNumberDisplay(num)}
                    </span>
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {Array.from({ length: num }, (_, i) => (
                        <span
                          key={i}
                          className="w-2 h-2 rounded-full bg-current opacity-75"
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
            {typeof current.greater === 'number' && (
              <div
                role="status"
                className={`text-xs font-bold ${
                  greaterOk ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                {greaterOk
                  ? `أحسنت! العدد (${toArabicNumberDisplay(ex.correctGreater)}) هو الأكبر.`
                  : 'انظر للنقاط مرة أخرى — أيهما أكثر عددًا؟'}
              </div>
            )}
          </div>

          {/* Smaller Sub-task */}
          <div className={`p-4 rounded-2xl border ${theme.wellBg} space-y-3`}>
            <div className={`text-sm sm:text-base font-extrabold ${theme.accentText}`}>
              {ex.promptSmallerAr}
            </div>
            <div className="grid grid-cols-2 gap-3">
              {ex.smallerPair.map((num) => {
                const selected = current.smaller === num;
                return (
                  <button
                    key={num}
                    type="button"
                    data-compare-smaller={num}
                    onClick={() =>
                      setCompareAnswers((prev) => ({
                        ...prev,
                        [ex.id]: { ...prev[ex.id], smaller: num },
                      }))
                    }
                    className={`min-h-[84px] p-3 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer tabular-nums ${
                      selected ? theme.choiceSelected : theme.choiceIdle
                    }`}
                  >
                    <span className="text-3xl font-extrabold leading-none">
                      {toArabicNumberDisplay(num)}
                    </span>
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {Array.from({ length: num }, (_, i) => (
                        <span
                          key={i}
                          className="w-2 h-2 rounded-full bg-current opacity-75"
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
            {typeof current.smaller === 'number' && (
              <div
                role="status"
                className={`text-xs font-bold ${
                  smallerOk ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                {smallerOk
                  ? `رائع! العدد (${toArabicNumberDisplay(ex.correctSmaller)}) هو الأصغر.`
                  : 'انظر للنقاط مرة أخرى — أيهما أقل عددًا؟'}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  };

  const renderOrderingExercise = (ex: MathOrderingAscDescExercise) => {
    const val = orderingAnswers[ex.id] ?? { ascending: [], descending: [] };
    return (
      <section
        key={ex.id}
        data-testid={`math-exercise-${ex.id}`}
        className={`${theme.cardBg} rounded-3xl p-5 sm:p-7 border ${theme.cardBorder} shadow-xs space-y-5`}
      >
        <div className="space-y-1">
          <h3 className={`text-lg sm:text-xl font-extrabold ${theme.accentText}`}>
            المهارة ٣: الترتيب التصاعدي والتنازلي (اسحب وأفلت)
          </h3>
          <p className="text-sm text-slate-600">
            اسحب كل بطاقة إلى موقعها الصحيح؛ ترتد البطاقة فورًا إذا وُضعت في مربع غير مناسب.
          </p>
        </div>

        <NumberOrderDragExercise
          key={`${resolvedClassroomId}-${dayIndex}-${ex.id}`}
          promptAscAr={ex.promptAscAr}
          promptDescAr={ex.promptDescAr}
          ascendingItems={ex.ascendingItems}
          descendingItems={ex.descendingItems}
          correctAscending={ex.correctAscending}
          correctDescending={ex.correctDescending}
          ascendingValue={val.ascending}
          descendingValue={val.descending}
          classroomTheme={resolvedClassroomId}
          onChangeAscending={(ascending) =>
            setOrderingAnswers((prev) => ({
              ...prev,
              [ex.id]: {
                ascending,
                descending: prev[ex.id]?.descending ?? [],
              },
            }))
          }
          onChangeDescending={(descending) =>
            setOrderingAnswers((prev) => ({
              ...prev,
              [ex.id]: {
                ascending: prev[ex.id]?.ascending ?? [],
                descending,
              },
            }))
          }
        />
      </section>
    );
  };

  const renderPrevNextExercise = (ex: MathPrevNextNumberExercise) => {
    const current = prevNextAnswers[ex.id] ?? {};
    const prevOk =
      typeof current.prev === 'number' && current.prev === ex.correctPrevious;
    const nextOk =
      typeof current.next === 'number' && current.next === ex.correctNext;

    return (
      <section
        key={ex.id}
        data-testid={`math-exercise-${ex.id}`}
        className={`${theme.cardBg} rounded-3xl p-5 sm:p-7 border ${theme.cardBorder} shadow-xs space-y-5`}
      >
        <div className="space-y-1">
          <h3 className={`text-lg sm:text-xl font-extrabold ${theme.accentText}`}>
            المهارة ٤: العدد السابق والعدد اللاحق
          </h3>
          <p className="text-sm text-slate-600">
            استعن بخط الأعداد (١–٥) لتحديد العدد الذي يسبق والعدد الذي يلي.
          </p>
        </div>

        {/* Visual Number Line 1..5 */}
        <div
          aria-label="خط الأعداد من ١ إلى ٥"
          className={`p-3 rounded-2xl border ${theme.wellBg} flex items-center justify-center gap-2 sm:gap-4`}
        >
          {[1, 2, 3, 4, 5].map((n) => {
            const isHighlighted = n === ex.prevTarget || n === ex.nextTarget;
            return (
              <div
                key={n}
                className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl border-2 flex items-center justify-center text-xl font-extrabold tabular-nums ${
                  isHighlighted ? theme.dayBtnSelected : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {toArabicNumberDisplay(n)}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Previous Number */}
          <div className={`p-4 rounded-2xl border ${theme.wellBg} space-y-3`}>
            <div className={`text-sm sm:text-base font-extrabold ${theme.accentText}`}>
              {ex.promptPrevAr}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {ex.prevOptions.map((opt) => {
                const selected = current.prev === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    data-prev-option={opt}
                    onClick={() =>
                      setPrevNextAnswers((prev) => ({
                        ...prev,
                        [ex.id]: { ...prev[ex.id], prev: opt },
                      }))
                    }
                    className={`min-h-[64px] p-3 rounded-2xl border-2 text-2xl font-extrabold transition-all cursor-pointer tabular-nums ${
                      selected ? theme.choiceSelected : theme.choiceIdle
                    }`}
                  >
                    {toArabicNumberDisplay(opt)}
                  </button>
                );
              })}
            </div>
            {typeof current.prev === 'number' && (
              <div
                role="status"
                className={`text-xs font-bold ${
                  prevOk ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                {prevOk
                  ? `صحيح! العدد السابق للعدد (${toArabicNumberDisplay(ex.prevTarget)}) هو (${toArabicNumberDisplay(ex.correctPrevious)}).`
                  : 'راجع خط الأعداد — ما الرقم الذي يأتي قبل هذا الرقم مباشرة؟'}
              </div>
            )}
          </div>

          {/* Next Number */}
          <div className={`p-4 rounded-2xl border ${theme.wellBg} space-y-3`}>
            <div className={`text-sm sm:text-base font-extrabold ${theme.accentText}`}>
              {ex.promptNextAr}
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {ex.nextOptions.map((opt) => {
                const selected = current.next === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    data-next-option={opt}
                    onClick={() =>
                      setPrevNextAnswers((prev) => ({
                        ...prev,
                        [ex.id]: { ...prev[ex.id], next: opt },
                      }))
                    }
                    className={`min-h-[64px] p-3 rounded-2xl border-2 text-2xl font-extrabold transition-all cursor-pointer tabular-nums ${
                      selected ? theme.choiceSelected : theme.choiceIdle
                    }`}
                  >
                    {toArabicNumberDisplay(opt)}
                  </button>
                );
              })}
            </div>
            {typeof current.next === 'number' && (
              <div
                role="status"
                className={`text-xs font-bold ${
                  nextOk ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                {nextOk
                  ? `ممتاز! العدد اللاحق للعدد (${toArabicNumberDisplay(ex.nextTarget)}) هو (${toArabicNumberDisplay(ex.correctNext)}).`
                  : 'راجع خط الأعداد — ما الرقم الذي يأتي بعد هذا الرقم مباشرة؟'}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  };

  return (
    <div
      dir="rtl"
      data-testid="young-learners-math-lesson-view"
      data-classroom-theme={resolvedClassroomId}
      className={`fixed inset-0 z-40 ${theme.pageBg} text-slate-900 overflow-y-auto`}
    >
      {/* Classroom Header */}
      <header
        className={`sticky top-0 z-30 ${theme.headerBg} border-b ${theme.headerBorder} shadow-sm`}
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

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6">
        {/* 10-Day Selector Strip */}
        <section
          aria-label="أيام منهج عالم الأرقام"
          className={`${theme.cardBg} rounded-3xl p-4 border ${theme.cardBorder} shadow-xs space-y-3`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className={`font-extrabold ${theme.accentText}`}>
              خطة عالم الأرقام (الأعداد ١–٥ في الأيام ١–٥ + المهارات الأربع في الأيام ٦–١٠)
            </span>
            <span className={`font-bold ${theme.subAccentText}`}>
              الحالة: {getStatusLabel(mathTask.status)}
              {resolvedTeacher ? ` · ${resolvedTeacher.name}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {Array.from({ length: curriculum.totalDays }, (_, i) => i + 1).map(
              (d) => {
                const dLesson = getMathDayLesson(resolvedClassroomId, d);
                const isSelected = d === dayIndex;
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
                    disabled={isSubmitting}
                    data-math-day={d}
                    onClick={() => {
                      if (isSubmitting) return;
                      void onSelectDay(d);
                    }}
                    className={`min-h-[44px] px-3.5 py-2 rounded-2xl border text-xs sm:text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed tabular-nums ${
                      isSelected
                        ? theme.dayBtnSelected
                        : done
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                        : theme.dayBtnIdle
                    }`}
                  >
                    اليوم {toArabicDigits(d)}: {label}
                    {done ? ' ✓' : ''}
                  </button>
                );
              }
            )}
          </div>
        </section>

        {/* Classroom Hero Banner */}
        <section
          className={`rounded-3xl p-5 sm:p-7 ${theme.heroBg} border ${theme.heroBorder} shadow-md flex items-center justify-between gap-4`}
        >
          <div className="space-y-2 min-w-0">
            <div
              className={`flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold ${theme.heroSubtext}`}
            >
              <span>
                {lesson.isSkillsPracticeDay
                  ? `تطبيق المهارات الأربع · اليوم ${toArabicDigits(dayIndex)}`
                  : `الرقم الجديد (${lesson.targetArabic ?? ''}) · اليوم ${toArabicDigits(dayIndex)} من ٥`}
              </span>
              <span aria-hidden="true">·</span>
              <span>{theme.classroomLabelAr}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-extrabold font-display leading-snug">
              {lesson.titleAr}
            </h2>
            <p className={`text-sm sm:text-base ${theme.heroSubtext}`}>
              {lesson.subtitleAr}
            </p>
          </div>
          <ClassroomEmblemSvg theme={resolvedClassroomId} />
        </section>

        {/* NUMBER INTRO DAYS (1-5): Learn -> Mandatory Trace -> Interactive Exercises */}
        {!lesson.isSkillsPracticeDay ? (
          <>
            <nav
              aria-label="مراحل درس الأرقام"
              className={`grid grid-cols-3 gap-2 sm:gap-3 ${theme.tabStripBg} p-1.5 rounded-2xl border ${theme.tabStripBorder}`}
            >
              <button
                type="button"
                onClick={() => handleStageSelect('learn')}
                className={`min-h-[48px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  stage === 'learn' ? theme.tabActive : theme.tabIdle
                }`}
              >
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>١. تعلّم الرقم</span>
              </button>

              <button
                type="button"
                data-testid="tab-math-trace"
                onClick={() => handleStageSelect('trace')}
                className={`min-h-[48px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  stage === 'trace'
                    ? theme.tabActive
                    : tracingComplete
                    ? 'text-emerald-800 hover:bg-white/60'
                    : theme.tabIdle
                }`}
              >
                <PenTool className="w-4 h-4 shrink-0" />
                <span>٢. الكتابة {tracingComplete ? '✓' : ''}</span>
              </button>

              <button
                type="button"
                disabled={!tracingComplete}
                data-testid="tab-math-exercises"
                onClick={() => handleStageSelect('exercises')}
                className={`min-h-[48px] px-3 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-colors ${
                  !tracingComplete
                    ? 'text-slate-400 cursor-not-allowed opacity-70'
                    : stage === 'exercises'
                    ? `${theme.tabActive} cursor-pointer`
                    : `${theme.tabIdle} cursor-pointer`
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

            {/* Stage 1: Number & Counting Visual */}
            {stage === 'learn' && (
              <section
                className={`${theme.cardBg} rounded-3xl p-5 sm:p-8 border ${theme.cardBorder} shadow-xs space-y-6`}
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  <div className="space-y-4 text-center md:text-right">
                    <div className="grid grid-cols-2 gap-4">
                      <div
                        className={`p-5 rounded-3xl border-2 ${theme.wellBg} text-center`}
                      >
                        <div className={`text-xs font-extrabold ${theme.subAccentText} mb-1`}>
                          الرقم بالعربية
                        </div>
                        <div
                          data-testid="display-target-arabic"
                          className={`text-6xl sm:text-7xl font-extrabold ${theme.accentText} leading-none tabular-nums`}
                        >
                          {lesson.targetArabic ??
                            toArabicNumberDisplay(traceTargetNumber)}
                        </div>
                      </div>

                      <div
                        className={`p-5 rounded-3xl border-2 ${theme.wellBg} text-center`}
                      >
                        <div className={`text-xs font-extrabold ${theme.subAccentText} mb-1`}>
                          الرقم بالإنجليزية
                        </div>
                        <div
                          data-testid="display-target-number"
                          className={`text-6xl sm:text-7xl font-extrabold ${theme.subAccentText} leading-none tabular-nums`}
                        >
                          {traceTargetNumber}
                        </div>
                      </div>
                    </div>

                    <p className="text-sm sm:text-base font-bold text-slate-700">
                      اضغط على كل {theme.itemNameAr} لعدّها من ١ حتى {lesson.targetArabic} ثم انتقل لتدريب الكتابة.
                    </p>
                  </div>

                  {/* Interactive Tap-to-Count Visual Container */}
                  <div
                    className={`p-6 rounded-3xl border ${theme.wellBg} flex flex-col items-center justify-center gap-4 min-h-[210px]`}
                  >
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      {Array.from(
                        { length: lesson.visualCount ?? traceTargetNumber },
                        (_, idx) => {
                          const active = countedTokens.includes(idx);
                          return (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => toggleCountedToken(idx)}
                              aria-label={`عدّ العنصر رقم ${idx + 1}`}
                              className={`p-2 rounded-2xl border-2 transition-all cursor-pointer min-w-[60px] min-h-[60px] flex items-center justify-center ${
                                active
                                  ? 'bg-emerald-50 border-emerald-400 shadow-xs'
                                  : 'bg-white border-transparent hover:border-slate-300'
                              }`}
                            >
                              <CountingTokenSvg
                                theme={resolvedClassroomId}
                                active={active}
                                index={idx}
                              />
                            </button>
                          );
                        }
                      )}
                    </div>

                    <div className={`text-xs sm:text-sm font-extrabold ${theme.subAccentText} tabular-nums`}>
                      تم عدّ {toArabicNumberDisplay(countedTokens.length)} من{' '}
                      {toArabicNumberDisplay(
                        lesson.visualCount ?? traceTargetNumber
                      )}
                    </div>
                  </div>
                </div>

                {lesson.learnedNumbers.length > 1 && (
                  <div className="pt-4 border-t border-slate-100 space-y-2">
                    <div className={`text-xs sm:text-sm font-extrabold ${theme.subAccentText}`}>
                      الأرقام التي تعلمناها حتى اليوم:
                    </div>
                    <div className={`flex flex-wrap items-center gap-3 text-base font-extrabold ${theme.accentText} tabular-nums`}>
                      {lesson.learnedNumbers.map((num, idx) => (
                        <React.Fragment key={num}>
                          {idx > 0 && (
                            <span aria-hidden="true" className="opacity-40">
                              ·
                            </span>
                          )}
                          <span>
                            {toArabicNumberDisplay(num)} ({num})
                          </span>
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                )}

                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    data-testid="btn-math-go-to-trace"
                    onClick={() => setStage('trace')}
                    className={`min-h-[52px] w-full sm:w-auto px-7 py-3 rounded-2xl ${theme.primaryBtn} font-extrabold text-base flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer`}
                  >
                    <span>التالي: كتابة الرقم بالإصبع</span>
                    <ChevronLeft className="w-5 h-5 shrink-0" />
                  </button>
                </div>
              </section>
            )}

            {/* Stage 2: Mandatory Number Tracing (1..5) */}
            {stage === 'trace' && (
              <section
                className={`${theme.cardBg} rounded-3xl p-5 sm:p-8 border ${theme.cardBorder} shadow-xs space-y-6`}
              >
                <div className="space-y-1">
                  <h3 className={`text-xl font-extrabold ${theme.accentText}`}>
                    تدريب الكتابة الإجباري للرقم ({traceTargetNumber} /{' '}
                    {lesson.targetArabic})
                  </h3>
                  <p className="text-sm text-slate-600">
                    تتبّع مسار الرقم فوق النقاط بإصبعك ثم اضغط «تحقق من الكتابة» لفتح التمارين.
                  </p>
                </div>

                <div className={`p-5 rounded-3xl border ${theme.wellBg} max-w-md mx-auto`}>
                  <NumberTracingCanvas
                    targetNumber={traceTargetNumber}
                    targetArabic={lesson.targetArabic}
                    labelAr={`تتبّع الرقم (${traceTargetNumber})`}
                    completed={Boolean(tracedNumbers[traceTargetNumber])}
                    classroomTheme={resolvedClassroomId}
                    onPassed={(num) => {
                      setTracedNumbers((prev) => ({ ...prev, [num]: true }));
                    }}
                  />
                </div>

                <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStage('learn')}
                    className={`min-h-[48px] w-full sm:w-auto px-5 py-2.5 rounded-2xl border font-bold text-sm cursor-pointer ${theme.secondaryBtn}`}
                  >
                    رجوع إلى تعلّم الرقم
                  </button>

                  <button
                    type="button"
                    disabled={!tracingComplete}
                    data-testid="btn-math-go-to-exercises"
                    onClick={() => setStage('exercises')}
                    className={`min-h-[52px] w-full sm:w-auto px-7 py-3 rounded-2xl ${theme.primaryBtn} disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed font-extrabold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer`}
                  >
                    {tracingComplete ? (
                      <>
                        <span>التالي: التمارين التفاعلية</span>
                        <ChevronLeft className="w-5 h-5 shrink-0" />
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 shrink-0" />
                        <span>أكمل تتبع الرقم لفتح التمارين</span>
                      </>
                    )}
                  </button>
                </div>
              </section>
            )}

            {/* Stage 3: Number Intro Exercises (Locked until tracing passes) */}
            {stage === 'exercises' && tracingComplete && (
              <div className="space-y-6">
                {isAlreadyApproved && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold flex items-center gap-2">
                    <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                    <span>
                      هذا الدرس مكتمل مسبقًا — يمكنك التدرب مجددًا بحرية دون تكرار النجوم.
                    </span>
                  </div>
                )}

                {lesson.exercises.map((ex, idx) => {
                  if (ex.kind === 'count_and_choose') {
                    return renderCountChooseExercise(ex, idx);
                  }
                  if (ex.kind === 'choose_target_number') {
                    return renderChooseTargetExercise(ex, idx);
                  }
                  return null;
                })}
              </div>
            )}
          </>
        ) : (
          /* DAYS 6-10 SKILLS PRACTICE: All 4 skills every day */
          <div className="space-y-6" data-testid="skills-practice-stage">
            {isAlreadyApproved && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm font-bold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                <span>
                  هذا الدرس مكتمل مسبقًا — يمكنك التدرب مجددًا بحرية دون تكرار النجوم.
                </span>
              </div>
            )}

            {lesson.exercises.map((ex) => {
              if (ex.kind === 'addition_within_5') {
                return renderAdditionExercise(ex);
              }
              if (ex.kind === 'compare_greater_smaller') {
                return renderCompareExercise(ex);
              }
              if (ex.kind === 'ordering_asc_desc') {
                return renderOrderingExercise(ex);
              }
              if (ex.kind === 'prev_next_number') {
                return renderPrevNextExercise(ex);
              }
              return null;
            })}
          </div>
        )}

        {/* Submit / Preview Verification Footer (Shown on Exercises Stage or Days 6-10) */}
        {(lesson.isSkillsPracticeDay ||
          (stage === 'exercises' && tracingComplete)) && (
          <section
            className={`${theme.cardBg} rounded-3xl p-5 sm:p-7 border ${theme.cardBorder} shadow-xs space-y-4`}
          >
            {submitError && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm font-bold"
              >
                {submitError}
              </div>
            )}

            {submitResult && (
              <div
                role="status"
                data-testid="math-submit-result"
                className={`p-4 rounded-2xl border text-sm font-extrabold flex items-center gap-2.5 ${
                  submitResult.ok
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-300 text-amber-900'
                }`}
              >
                <Sparkles className="w-5 h-5 shrink-0" />
                <span>{submitResult.message}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              {!lesson.isSkillsPracticeDay ? (
                <button
                  type="button"
                  onClick={() => setStage('trace')}
                  className={`min-h-[48px] w-full sm:w-auto px-5 py-2.5 rounded-2xl border font-bold text-sm cursor-pointer ${theme.secondaryBtn}`}
                >
                  رجوع إلى لوحة الكتابة
                </button>
              ) : (
                <div className="text-xs font-bold text-slate-600">
                  أكمل المهارات الأربع في هذا اليوم ثم تحقق من إجاباتك.
                </div>
              )}

              <button
                type="button"
                disabled={!isAllExercisesFilled || isSubmitting}
                data-testid="btn-submit-math-lesson"
                onClick={handleSubmit}
                className={`min-h-[54px] w-full sm:w-auto px-8 py-3 rounded-2xl ${theme.primaryBtn} disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed font-extrabold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer`}
              >
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <span>
                  {isSubmitting
                    ? 'جارٍ التحقق...'
                    : onSubmitAutoTask
                    ? 'إرسال الإجابات واعتماد الدرس'
                    : 'تحقق من إجابات التمارين (معاينة)'}
                </span>
              </button>
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
