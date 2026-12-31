import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Lock,
  MessageSquareText,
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
  EnglishInteractiveExercise,
  EnglishWordItem,
  HoneyEnglishExerciseSubmission,
  StudentRecord,
} from '../types/academy';
import {
  AcademyDayGateNotice,
  getAcademyDayAccessMode,
  getOpenAcademyDays,
  isAcademyDayAccessAllowed,
  type AcademyDayGateProps,
} from './AcademyDayGate';
import { CaseDragMatchExercise } from './CaseDragMatchExercise';

export const OCEAN_WORD_IMAGE_MAP: Readonly<Record<string, string>> = {
  apple: '/assets/english/honey/apple.svg',
  ant: '/assets/english/ocean/ant.svg',
  back: '/assets/english/ocean/back.svg',
  bag: '/assets/english/ocean/bag.svg',
  cat: '/assets/english/honey/cat.svg',
  car: '/assets/english/ocean/car.svg',
  dog: '/assets/english/honey/dog.svg',
  dad: '/assets/english/ocean/dad.svg',
  egg: '/assets/english/ocean/egg.svg',
  fish: '/assets/english/ocean/fish.svg',
  goat: '/assets/english/honey/goat.svg',
  hat: '/assets/english/ocean/hat.svg',
  ice: '/assets/english/ocean/ice.svg',
  jellyfish: '/assets/english/ocean/jellyfish.svg',
  king: '/assets/english/ocean/king.svg',
  lap: '/assets/english/ocean/lap.svg',
  man: '/assets/english/ocean/man.svg',
  nose: '/assets/english/ocean/nose.svg',
  orange: '/assets/english/ocean/orange.svg',
};

export function getOceanWordImageUrl(word: string, fallbackUrl?: string): string {
  const key = word.trim().toLowerCase();
  return OCEAN_WORD_IMAGE_MAP[key] || fallbackUrl || '';
}

function getOceanWordAudioKey(item: Pick<EnglishWordItem, 'word' | 'wordAudioKey'>): string {
  return (
    item.wordAudioKey ??
    `ocean_kg2_word_${item.word.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')}`
  );
}

const OCEAN_DAY_SHORT_TAGS: Readonly<Record<number, string>> = {
  1: 'A–B',
  2: 'C–D',
  3: 'E–F',
  4: 'G–H',
  5: 'I–J',
  6: 'K–L',
  7: 'M–N',
  8: 'O',
  9: 'مراجعة A–G',
  10: 'مراجعة A–O',
};

type OceanSlide =
  | { id: 'learn'; kind: 'learn'; titleAr: string }
  | { id: string; kind: 'exercise'; titleAr: string; exercise: EnglishInteractiveExercise }
  | { id: 'complete'; kind: 'complete'; titleAr: string };

export interface OceanEnglishLessonViewProps extends AcademyDayGateProps {
  student: StudentRecord;
  isSupervisorPreview?: boolean;
  onSelectDay: (day: number) => void | Promise<void>;
  onSubmitAutoTask: (
    subjectId: 'english' | 'math',
    answer: EnglishAutoAnswerPayload | { number: number },
    dayOverride?: number
  ) => Promise<AutoTaskSubmitResponse>;
  onClose: () => void;
}

export const OceanEnglishLessonView: React.FC<OceanEnglishLessonViewProps> = ({
  student,
  isSupervisorPreview = false,
  academySettings,
  academySettingsLoaded,
  academySettingsError,
  onRetryAcademySettings,
  onSelectDay,
  onSubmitAutoTask,
  onClose,
}) => {
  const oceanCurriculum = getEnglishCurriculumForClassroom('ocean');
  const gateProps: AcademyDayGateProps = {
    academySettings,
    academySettingsLoaded,
    academySettingsError,
    onRetryAcademySettings,
    isSupervisorPreview,
  };
  const gateMode = getAcademyDayAccessMode(gateProps);
  const openDays = useMemo(
    () => getOpenAcademyDays(gateProps),
    [academySettings, academySettingsLoaded, academySettingsError, isSupervisorPreview]
  );

  const preferredDay = Math.max(
    1,
    Math.min(oceanCurriculum.totalDays, Math.round(student.currentDay || 1))
  );

  const [activeDay, setActiveDay] = useState<number>(() =>
    isSupervisorPreview || openDays.includes(preferredDay)
      ? preferredDay
      : openDays[openDays.length - 1] ?? preferredDay
  );
  useEffect(() => {
    const nextPreferred = Math.max(
      1,
      Math.min(oceanCurriculum.totalDays, Math.round(student.currentDay || 1))
    );
    if (isSupervisorPreview || openDays.includes(nextPreferred)) {
      setActiveDay(nextPreferred);
    } else if (openDays.length > 0 && !openDays.includes(activeDay)) {
      setActiveDay(openDays[openDays.length - 1]);
    }
  }, [student.currentDay, oceanCurriculum.totalDays, isSupervisorPreview, openDays]);

  const isActiveDayAllowed = isAcademyDayAccessAllowed(activeDay, gateProps);
  const lesson: ClassroomEnglishDayLesson = getEnglishDayLesson('ocean', activeDay);
  const dayTasks = student.days[activeDay] || student.days[1];
  const englishTask = dayTasks?.english ?? { status: 'not_started' };
  const teacher = getStaffForAssignment('ocean', 'english');

  const [slideIndex, setSlideIndex] = useState<number>(0);
  const [activeAudioKey, setActiveAudioKey] = useState<string | null>(null);
  const [audioNotice, setAudioNotice] = useState<string>('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [slideGuidance, setSlideGuidance] = useState<string>('');

  // Interactive exercise answers state
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [wordSelections, setWordSelections] = useState<Record<string, string>>({});
  const [selectedCaseChar, setSelectedCaseChar] = useState<string>('');

  // Server submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [serverResult, setServerResult] = useState<AutoTaskSubmitResponse | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);

  // Stop residual audio when leaving the view
  useEffect(() => {
    return () => {
      audioService.stopAllSpeech();
    };
  }, []);

  // Reset per-day interaction state when activeDay changes
  useEffect(() => {
    setSlideIndex(0);
    setActiveAudioKey(null);
    setAudioNotice('');
    setSlideGuidance('');
    setMatchedPairs({});
    setWordSelections({});
    setSelectedCaseChar('');
    setSubmitError('');
    setServerResult(null);
  }, [activeDay]);

  // Central academy day lock strictly governs day availability (local highestUnlockedDay removed)

  const slides: OceanSlide[] = useMemo(() => {
    const exerciseSlides: OceanSlide[] = lesson.exercises.map((exercise, idx) => ({
      id: exercise.id,
      kind: 'exercise',
      titleAr:
        exercise.kind === 'match_uppercase_lowercase'
          ? 'نشاط توصيل الحروف'
          : exercise.kind === 'pick_word_by_letter'
          ? `نشاط اختيار الكلمة (${toArabicDigits(idx)})`
          : 'نشاط تمييز الحرف الكبير والصغير',
      exercise,
    }));

    return [
      {
        id: 'learn',
        kind: 'learn',
        titleAr: lesson.isReviewDay ? 'المراجعة التراكمية' : 'تعلّم الحروف والكلمات',
      },
      ...exerciseSlides,
      {
        id: 'complete',
        kind: 'complete',
        titleAr: 'إنهاء الدرس وحفظ النتيجة',
      },
    ];
  }, [lesson.exercises, lesson.isReviewDay]);

  const safeSlideIndex = Math.min(Math.max(0, slideIndex), slides.length - 1);
  const currentSlide = slides[safeSlideIndex];
  const progressPercent = Math.round(((safeSlideIndex + 1) / slides.length) * 100);

  // Scroll back to the top whenever the active day or slide changes
  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [activeDay, safeSlideIndex]);

  const isAlreadyApproved =
    englishTask.status === 'auto_approved' || englishTask.status === 'teacher_approved';

  const isExerciseComplete = (ex: EnglishInteractiveExercise): boolean => {
    if (ex.kind === 'match_uppercase_lowercase') {
      const pairs = ex.matchPairs ?? [];
      return pairs.length > 0 && pairs.every((p) => matchedPairs[p.uppercase] === p.lowercase);
    }
    if (ex.kind === 'pick_word_by_letter') {
      return Boolean(wordSelections[ex.id]);
    }
    if (ex.kind === 'distinguish_case') {
      return Boolean(selectedCaseChar);
    }
    return false;
  };

  const allExercisesCompleted = lesson.exercises.every(isExerciseComplete);

  const playOceanAudioSlot = (audioKey: string, slotLabelAr: string) => {
    const entry = getAudioCatalogEntry(audioKey);
    if (!entry || entry.availability !== 'available') {
      setActiveAudioKey(null);
      setAudioNotice(`${slotLabelAr}: التسجيل الصوتي غير متاح حاليًا.`);
      return;
    }

    setAudioNotice('');
    setActiveAudioKey(audioKey);
    const res = audioService.playCatalogClip(audioKey, {
      mode: 'replace',
      onComplete: () => {
        setActiveAudioKey((curr) => (curr === audioKey ? null : curr));
      },
      onError: (msg) => {
        setActiveAudioKey((curr) => (curr === audioKey ? null : curr));
        setAudioNotice(
          `${slotLabelAr}: ${msg || 'تعذّر تشغيل التسجيل الصوتي حاليًا، يرجى المحاولة مجددًا.'}`
        );
      },
    });

    if (!res.played) {
      setActiveAudioKey(null);
      setAudioNotice(`${slotLabelAr}: تعذّر بدء تشغيل الصوت حاليًا، اضغط مرة أخرى للمحاولة.`);
    }
  };

  const handleSelectDay = (day: number) => {
    if (day < 1 || day > oceanCurriculum.totalDays) return;
    if (!isAcademyDayAccessAllowed(day, gateProps)) return;
    setActiveDay(day);
    void onSelectDay(day);
  };

  const handleNextSlide = () => {
    if (
      !isSupervisorPreview &&
      currentSlide.kind === 'exercise' &&
      !isExerciseComplete(currentSlide.exercise)
    ) {
      setSlideGuidance('أكمل هذا النشاط التفاعلي أولًا ثم انتقل إلى الشريحة التالية.');
      return;
    }
    setSlideGuidance('');
    setSlideIndex((prev) => Math.min(slides.length - 1, prev + 1));
  };

  const handlePrevSlide = () => {
    setSlideGuidance('');
    setSlideIndex((prev) => Math.max(0, prev - 1));
  };

  const handleSubmitLesson = async () => {
    if (isSupervisorPreview || isSubmitting || !allExercisesCompleted) return;
    setSubmitError('');
    setServerResult(null);

    const exercises: HoneyEnglishExerciseSubmission[] = [];

    for (const ex of lesson.exercises) {
      if (ex.kind === 'match_uppercase_lowercase') {
        const pairs = ex.matchPairs ?? [];
        exercises.push({
          id: ex.id,
          kind: 'match_uppercase_lowercase',
          pairs: pairs.map((p) => ({
            uppercase: p.uppercase,
            lowercase: matchedPairs[p.uppercase] ?? '',
          })),
        });
      } else if (ex.kind === 'pick_word_by_letter') {
        exercises.push({
          id: ex.id,
          kind: 'pick_word_by_letter',
          targetLetter: ex.targetLetter,
          selectedWord: wordSelections[ex.id] ?? '',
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
          mode: 'ocean_kg2_v1',
          exercises,
        },
        activeDay
      );
      const isServerApproved =
        res.approved === true &&
        (res.status === 'auto_approved' || res.status === 'teacher_approved');
      setServerResult(res);
      if (isServerApproved) {
        playOceanAudioSlot(
          lesson.audioKeys.celebrationPhraseKey ?? 'ocean_kg2_wonderful_work',
          'جملة التشجيع'
        );
      } else {
        playOceanAudioSlot(
          lesson.audioKeys.closingPhraseKey ?? 'ocean_kg2_keep_learning',
          'تشجيع الاستمرار'
        );
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'تعذّر إرسال إجابات الدرس، يرجى المحاولة مجددًا.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderWordImage = (item: {
    word: string;
    arabicMeaning: string;
    imageUrl?: string;
  }) => {
    const src = getOceanWordImageUrl(item.word, item.imageUrl);
    const isBroken = Boolean(brokenImages[item.word]);

    if (!src || isBroken) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center rounded-xl bg-sky-100/80 text-[#0C4A6E] font-extrabold text-sm">
          <span className="text-xl leading-none">{item.word.charAt(0)}</span>
          <span className="text-[11px] mt-1">{item.word}</span>
        </div>
      );
    }

    return (
      <img
        src={src}
        alt={`${item.word} - ${item.arabicMeaning}`}
        onError={() => setBrokenImages((prev) => ({ ...prev, [item.word]: true }))}
        className="w-full h-full object-contain select-none"
      />
    );
  };

  const renderAudioActionButton = (
    audioKey: string,
    label: string,
    slotLabelAr: string,
    testId: string,
    variant: 'primary' | 'secondary' | 'word' = 'primary'
  ) => {
    const entry = getAudioCatalogEntry(audioKey);
    const isAvailable = Boolean(entry && entry.availability === 'available');
    const isActive = activeAudioKey === audioKey;

    const paletteClass = !isAvailable
      ? 'bg-slate-100 border-slate-300 text-slate-500 hover:bg-slate-200/70'
      : isActive
      ? 'bg-[#0D9488] border-[#0F766E] text-white shadow-sm'
      : variant === 'primary'
      ? 'bg-[#0C4A6E] hover:bg-[#075985] border-[#0C4A6E] text-white'
      : variant === 'secondary'
      ? 'bg-[#0369A1] hover:bg-[#0284C7] border-[#0369A1] text-white'
      : 'bg-sky-50 hover:bg-sky-100 border-sky-300 text-[#0C4A6E]';

    return (
      <button
        type="button"
        data-testid={testId}
        data-audio-key={audioKey}
        data-audio-available={isAvailable ? 'true' : 'false'}
        onClick={() => playOceanAudioSlot(audioKey, slotLabelAr)}
        className={`min-h-[46px] w-full px-3.5 py-2.5 rounded-xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer touch-manipulation ${paletteClass}`}
      >
        {isAvailable ? (
          <Volume2 className="w-4 h-4 shrink-0" />
        ) : (
          <VolumeX className="w-4 h-4 shrink-0" />
        )}
        <span className="truncate">{label}</span>
      </button>
    );
  };

  const renderLearnSlide = () => {
    const groups = lesson.letterGroups ?? [];
    const gridClass =
      groups.length === 1
        ? 'grid-cols-1 max-w-2xl mx-auto'
        : groups.length === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

    return (
      <div className="space-y-5">
        {lesson.isReviewDay && (
          <div className="rounded-2xl border border-teal-200 bg-teal-50/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-800">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  {activeDay === 9
                    ? 'مراجعة تراكمية شاملة: A–G (بدون حروف جديدة)'
                    : 'المراجعة الختامية الشاملة: A–O (١٥ حرفًا و١٩ كلمة)'}
                </span>
              </div>
              <p className="text-xs sm:text-sm text-teal-900 font-medium">{lesson.subtitleAr}</p>
            </div>
            <div className="sm:w-56 shrink-0">
              {renderAudioActionButton(
                lesson.audioKeys.reviewPhraseKey ?? 'ocean_kg2_lets_review',
                'تشغيل جملة المراجعة',
                'جملة المراجعة',
                'btn-ocean-review-phrase',
                'secondary'
              )}
            </div>
          </div>
        )}

        <div className={`grid gap-4 sm:gap-5 ${gridClass}`}>
          {groups.map((group) => {
            const wordsGridClass =
              group.words.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1';

            return (
              <section
                key={group.letter}
                data-testid={`ocean-letter-group-${group.letter}`}
                className="rounded-3xl border border-sky-200 bg-white p-4 sm:p-5 shadow-xs flex flex-col gap-4"
              >
                {/* Letter Display Header: Capital & Small */}
                <div className="rounded-2xl bg-[#F0F9FF] border border-sky-200/80 p-4 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs font-extrabold text-[#0369A1]">
                      الحرف الكبير والصغير
                    </div>
                    <div className="text-xs text-slate-600 font-medium">
                      استمع لاسم الحرف وصوته ثم تدرّب على كلماته
                    </div>
                  </div>
                  <div
                    dir="ltr"
                    data-testid={`ocean-letter-pair-${group.letter}`}
                    className="flex items-baseline gap-2.5 px-4 py-2 rounded-2xl bg-white border border-sky-200 shadow-2xs shrink-0"
                  >
                    <span className="text-4xl sm:text-5xl font-black text-[#0C4A6E] leading-none">
                      {group.letter}
                    </span>
                    <span className="text-3xl sm:text-4xl font-extrabold text-[#0D9488] leading-none">
                      {group.lowercase}
                    </span>
                  </div>
                </div>

                {/* Dedicated Buttons: Letter Name vs Phonics Sound */}
                <div className="grid grid-cols-2 gap-2.5">
                  {renderAudioActionButton(
                    group.letterNameAudioKey ?? `ocean_kg2_letter_${group.lowercase}_name`,
                    `اسم الحرف (${group.letter})`,
                    `اسم الحرف ${group.letter}`,
                    `btn-letter-name-${group.letter}`,
                    'primary'
                  )}
                  {renderAudioActionButton(
                    group.letterAudioKey ?? `ocean_kg2_letter_${group.lowercase}`,
                    `صوت الحرف Phonics`,
                    `صوت الحرف ${group.letter}`,
                    `btn-letter-phonics-${group.letter}`,
                    'secondary'
                  )}
                </div>

                {/* Approved Words Grouped Cleanly Under Their Letter */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[#0C4A6E]">
                    {group.words.length > 1
                      ? `كلمات حرف (${group.letter}):`
                      : `كلمة حرف (${group.letter}):`}
                  </div>
                  <div className={`grid gap-3 ${wordsGridClass}`}>
                    {group.words.map((item) => {
                      const wordAudioKey = getOceanWordAudioKey(item);
                      const slug = item.word.trim().toLowerCase();
                      return (
                        <div
                          key={item.word}
                          data-testid={`ocean-word-card-${slug}`}
                          className="rounded-2xl border border-sky-200 bg-[#F8FCFF] p-3 flex flex-col items-center text-center gap-2.5"
                        >
                          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white border border-sky-100 p-2 flex items-center justify-center shrink-0">
                            {renderWordImage(item)}
                          </div>
                          <div>
                            <div
                              dir="ltr"
                              className="text-lg sm:text-xl font-black text-[#0C4A6E] leading-tight"
                            >
                              {item.word}
                            </div>
                            <div className="text-xs sm:text-sm font-bold text-slate-600 mt-0.5">
                              {item.arabicMeaning}
                            </div>
                          </div>
                          {renderAudioActionButton(
                            wordAudioKey,
                            `نطق ${item.word}`,
                            `كلمة ${item.word}`,
                            `btn-word-audio-${slug}`,
                            'word'
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    );
  };

  const renderExerciseSlide = (exercise: EnglishInteractiveExercise) => {
    if (exercise.kind === 'match_uppercase_lowercase') {
      const pairs = exercise.matchPairs ?? [];
      return (
        <div className="rounded-3xl border border-sky-200 bg-white p-3 sm:p-6 shadow-xs space-y-3 sm:space-y-4">
          <div className="flex items-center gap-2 text-sm sm:text-lg font-extrabold text-[#0C4A6E]">
            <Puzzle className="w-5 h-5 text-[#0369A1] shrink-0" />
            <span>{exercise.promptAr}</span>
          </div>

          <CaseDragMatchExercise
            theme="ocean"
            pairs={pairs}
            matchedPairs={matchedPairs}
            onMatchSuccess={(upper, lower) => {
              setSlideGuidance('');
              setMatchedPairs((prev) => ({ ...prev, [upper]: lower }));
            }}
            onResetMatches={() => {
              setMatchedPairs({});
            }}
          />
        </div>
      );
    }

    if (exercise.kind === 'pick_word_by_letter') {
      const selectedWord = wordSelections[exercise.id] ?? '';
      const isCorrectSelected = selectedWord && selectedWord === exercise.correctWord;
      const targetLower = exercise.targetLetter.toLowerCase();

      return (
        <div className="rounded-3xl border border-sky-200 bg-white p-4 sm:p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-extrabold text-[#0369A1]">
                الحرف المستهدف: {exercise.targetLetter} / {targetLower}
              </div>
              <h3 className="text-base sm:text-lg font-extrabold text-[#0C4A6E]">
                {exercise.promptAr}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:w-80 shrink-0">
              {renderAudioActionButton(
                `ocean_kg2_letter_${targetLower}_name`,
                `اسم (${exercise.targetLetter})`,
                `اسم الحرف ${exercise.targetLetter}`,
                `btn-ex-name-${exercise.id}`,
                'primary'
              )}
              {renderAudioActionButton(
                `ocean_kg2_letter_${targetLower}`,
                `صوت (${exercise.targetLetter})`,
                `صوت الحرف ${exercise.targetLetter}`,
                `btn-ex-phonics-${exercise.id}`,
                'secondary'
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {(exercise.wordOptions ?? []).map((opt) => {
              const isSelected = selectedWord === opt.word;
              const isThisCorrect = opt.word === exercise.correctWord;
              const optSlug = opt.word.trim().toLowerCase();
              const optAudioKey = `ocean_kg2_word_${optSlug}`;

              return (
                <div
                  key={opt.word}
                  className={`rounded-2xl border-2 p-3.5 transition-all flex items-center justify-between gap-3 ${
                    isSelected
                      ? isThisCorrect
                        ? 'border-emerald-500 bg-emerald-50 shadow-xs'
                        : 'border-rose-400 bg-rose-50'
                      : 'border-sky-200 bg-[#F8FCFF] hover:border-[#0369A1]'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`pick-word-opt-${exercise.id}-${optSlug}`}
                    onClick={() => {
                      setSlideGuidance('');
                      setWordSelections((prev) => ({ ...prev, [exercise.id]: opt.word }));
                    }}
                    className="flex-1 flex items-center gap-3 text-right cursor-pointer touch-manipulation min-h-[68px]"
                  >
                    <div className="w-20 h-20 rounded-xl bg-white border border-sky-100 p-1.5 flex items-center justify-center shrink-0">
                      {renderWordImage(opt)}
                    </div>
                    <div className="text-right">
                      <div dir="ltr" className="text-lg font-black text-[#0C4A6E] text-left">
                        {opt.word}
                      </div>
                      <div className="text-xs font-bold text-slate-600 mt-0.5">
                        {opt.arabicMeaning}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`استماع إلى ${opt.word}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      playOceanAudioSlot(optAudioKey, `كلمة ${opt.word}`);
                    }}
                    className="min-w-[44px] min-h-[44px] rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-[#0369A1] flex items-center justify-center shrink-0 cursor-pointer touch-manipulation"
                  >
                    <Volume2 className="w-5 h-5" />
                  </button>
                </div>
              );
            })}
          </div>

          {selectedWord && (
            <div
              role="status"
              className={`p-3.5 rounded-2xl border text-sm font-bold flex items-center gap-2 ${
                isCorrectSelected
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-amber-50 border-amber-300 text-amber-900'
              }`}
            >
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                {isCorrectSelected
                  ? `أحسنت يا بطل المحيط! كلمة (${selectedWord}) تبدأ بالحرف (${exercise.targetLetter}).`
                  : `اخترت (${selectedWord}) — جرّب كلمة تبدأ بصوت الحرف (${exercise.targetLetter}).`}
              </span>
            </div>
          )}
        </div>
      );
    }

    // distinguish_case
    const targetLower = exercise.targetLetter.toLowerCase();
    const isCaseCorrect = selectedCaseChar && selectedCaseChar === exercise.correctChar;

    return (
      <div className="rounded-3xl border border-sky-200 bg-white p-4 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-extrabold text-[#0369A1]">
              تمييز الكبير والصغير للحرف ({exercise.targetLetter})
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-[#0C4A6E]">
              {exercise.promptAr}
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:w-80 shrink-0">
            {renderAudioActionButton(
              `ocean_kg2_letter_${targetLower}_name`,
              `اسم (${exercise.targetLetter})`,
              `اسم الحرف ${exercise.targetLetter}`,
              `btn-case-name-${exercise.id}`,
              'primary'
            )}
            {renderAudioActionButton(
              `ocean_kg2_letter_${targetLower}`,
              `صوت (${exercise.targetLetter})`,
              `صوت الحرف ${exercise.targetLetter}`,
              `btn-case-phonics-${exercise.id}`,
              'secondary'
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4" dir="ltr">
          {(exercise.caseChoices ?? []).map((char) => {
            const isSelected = selectedCaseChar === char;
            const isRight = char === exercise.correctChar;
            return (
              <button
                key={char}
                type="button"
                data-testid={`case-choice-${char}`}
                onClick={() => {
                  setSlideGuidance('');
                  setSelectedCaseChar(char);
                }}
                className={`min-h-[88px] rounded-2xl border-2 text-3xl sm:text-4xl font-black transition-all cursor-pointer touch-manipulation ${
                  isSelected
                    ? isRight
                      ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-xs'
                      : 'border-rose-400 bg-rose-50 text-rose-800'
                    : 'border-sky-200 bg-[#F8FCFF] hover:border-[#0369A1] hover:bg-sky-50 text-[#0C4A6E]'
                }`}
              >
                {char}
              </button>
            );
          })}
        </div>

        {selectedCaseChar && (
          <div
            role="status"
            className={`p-3.5 rounded-2xl border text-sm font-bold flex items-center gap-2 ${
              isCaseCorrect
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-300 text-amber-900'
            }`}
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>
              {isCaseCorrect
                ? `رائع! الاختيار (${selectedCaseChar}) صحيح ومطابق للمطلوب.`
                : `اخترت (${selectedCaseChar}) — راجع الفرق بين الكبير والصغير وجرّب مرة أخرى.`}
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderCompleteSlide = () => {
    return (
      <div className="rounded-3xl border border-sky-200 bg-white p-5 sm:p-7 shadow-xs space-y-5 max-w-2xl mx-auto">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-100 text-[#0369A1] flex items-center justify-center">
            <Award className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-extrabold text-[#0C4A6E]">
            ملخص أنشطة {lesson.titleAr}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 font-medium">
            {isSupervisorPreview
              ? 'أنت في وضع المعاينة الإشرافية — يمكنك استعراض التشجيع الصوتي وملخص الدرس دون تعديل رصيد الطالب.'
              : 'راجع جاهزية التمارين ثم اضغط على زر الإرسال لتقييم الإجابات واحتساب النجوم.'}
          </p>
        </div>

        <div className="space-y-2.5">
          {lesson.exercises.map((ex, idx) => {
            const done = isExerciseComplete(ex);
            const isApprovedSummary =
              isAlreadyApproved ||
              (serverResult?.approved === true &&
                (serverResult.status === 'auto_approved' ||
                  serverResult.status === 'teacher_approved'));
            return (
              <div
                key={ex.id}
                className={`rounded-2xl border px-4 py-3 flex items-center justify-between gap-3 ${
                  !done
                    ? 'border-amber-200 bg-amber-50/70 text-amber-900'
                    : isApprovedSummary
                    ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                    : 'border-sky-200 bg-sky-50/70 text-[#0C4A6E]'
                }`}
              >
                <span className="text-xs sm:text-sm font-bold">
                  {toArabicDigits(idx + 1)}. {ex.promptAr}
                </span>
                <span className="text-xs font-extrabold shrink-0">
                  {!done
                    ? 'غير مكتمل'
                    : isApprovedSummary
                    ? 'معتمد ✓'
                    : 'تم اختيار إجابة'}
                </span>
              </div>
            );
          })}
        </div>

        {/* Dedicated Ocean Celebration & Closing Phrases */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {renderAudioActionButton(
            lesson.audioKeys.celebrationPhraseKey ?? 'ocean_kg2_wonderful_work',
            'تشغيل عبارة التشجيع',
            'تشجيع الإتمام',
            'btn-ocean-celebration',
            'primary'
          )}
          {renderAudioActionButton(
            lesson.audioKeys.closingPhraseKey ?? 'ocean_kg2_keep_learning',
            'تشغيل عبارة الاستمرار',
            'تشجيع الاستمرار',
            'btn-ocean-closing',
            'secondary'
          )}
        </div>

        {submitError && (
          <div className="p-3.5 rounded-2xl border border-rose-200 bg-rose-50 text-rose-800 text-xs sm:text-sm font-bold">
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
              className={`p-4 rounded-2xl border text-sm font-bold space-y-1 ${
                isServerApproved
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <div>{serverResult.feedback}</div>
              {isServerApproved ? (
                <div className="text-xs text-emerald-800">
                  {serverResult.starsAwarded > 0
                    ? `تم حفظ النتيجة وإضافة +${toArabicDigits(serverResult.starsAwarded)} نجوم · الإجمالي: ${toArabicDigits(serverResult.totalStars ?? student.stars)}`
                    : `مكتمل مسبقًا — لم تُضَف نجوم مكررة · الإجمالي: ${toArabicDigits(serverResult.totalStars ?? student.stars)}`}
                </div>
              ) : (
                <div className="text-xs text-amber-800">
                  {isAlreadyApproved
                    ? 'لم تُحفظ هذه المحاولة الجديدة لأن بعض الإجابات غير صحيحة. حالتك السابقة المعتمدة ما زالت محفوظة.'
                    : 'لم يُعتمد الدرس ولم تُحفظ النجوم بعد — حالة اليوم ما زالت «لم يبدأ». راجع الإجابات ثم أعد الإرسال.'}
                </div>
              )}
            </div>
          );
        })()}

        {!isSupervisorPreview && (
          <button
            type="button"
            data-testid="btn-ocean-submit"
            disabled={isSubmitting || !allExercisesCompleted}
            onClick={handleSubmitLesson}
            className={`min-h-[52px] w-full rounded-2xl font-extrabold text-sm sm:text-base transition-colors flex items-center justify-center gap-2 ${
              allExercisesCompleted && !isSubmitting
                ? 'bg-[#0369A1] hover:bg-[#0C4A6E] text-white cursor-pointer'
                : 'bg-slate-200 text-slate-500 cursor-not-allowed'
            }`}
          >
            <Star className="w-5 h-5 shrink-0" />
            <span>
              {isSubmitting
                ? 'جاري إرسال الإجابات والتحقق...'
                : isAlreadyApproved
                ? 'إعادة إرسال ومراجعة الدرس'
                : 'إرسال وحفظ نجوم درس المحيط'}
            </span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div
      dir="rtl"
      data-testid="ocean-english-lesson-view"
      className="fixed inset-0 h-dvh max-h-dvh z-50 bg-[#F4FBFE] text-slate-900 flex flex-col overflow-hidden"
    >
      {/* Compact Sticky Ocean Header */}
      <header className="shrink-0 bg-white/95 backdrop-blur-sm border-b border-sky-200 px-3 sm:px-6 py-2 sm:py-3">
        <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => {
                audioService.stopAllSpeech();
                onClose();
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-[#0C4A6E] font-bold text-xs sm:text-sm flex items-center gap-1.5 shrink-0 cursor-pointer touch-manipulation"
            >
              <ArrowRight className="w-4 h-4 shrink-0" />
              <span>العودة</span>
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold text-[#0369A1]">
                  فصل المحيط KG2 · اللغة الإنجليزية
                </span>
                {isSupervisorPreview && (
                  <span
                    data-testid="ocean-supervisor-preview-badge"
                    className="px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 text-[11px] font-extrabold text-teal-800"
                  >
                    معاينة المشرفة
                  </span>
                )}
              </div>
              <h1 className="text-sm sm:text-lg font-extrabold text-[#0C4A6E] truncate">
                اليوم {toArabicDigits(activeDay)}: {lesson.titleAr}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {teacher && (
              <span className="hidden md:inline-flex items-center px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-[#0C4A6E]">
                {teacher.title} {teacher.name}
              </span>
            )}
            <span className="px-3 py-1.5 rounded-xl bg-sky-50 border border-sky-200 text-xs font-bold text-[#0369A1]">
              {getStatusLabel(englishTask.status)}
            </span>
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-900">
              <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
              <span>{toArabicDigits(student.stars)}</span>
            </span>
          </div>
        </div>

        {/* 10-Day Curriculum Strip */}
        <div className="max-w-5xl mx-auto mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-1">
          {Array.from({ length: oceanCurriculum.totalDays }, (_, i) => i + 1).map((dayNum) => {
            const isLocked = !isAcademyDayAccessAllowed(dayNum, gateProps);
            const isCurrent = !isLocked && dayNum === activeDay;
            const dayDone =
              student.days[dayNum]?.english?.status === 'auto_approved' ||
              student.days[dayNum]?.english?.status === 'teacher_approved';

            return (
              <button
                key={dayNum}
                type="button"
                disabled={isLocked}
                aria-disabled={isLocked}
                data-day-locked={isLocked ? 'true' : 'false'}
                data-testid={`ocean-day-btn-${dayNum}`}
                onClick={() => handleSelectDay(dayNum)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold whitespace-nowrap flex items-center gap-1.5 shrink-0 transition-colors ${
                  isCurrent
                    ? 'bg-[#0C4A6E] border-[#0C4A6E] text-white cursor-pointer'
                    : isLocked
                    ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                    : dayDone
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100 cursor-pointer'
                    : 'bg-white border-sky-200 text-[#0C4A6E] hover:bg-sky-50 cursor-pointer'
                }`}
              >
                {isLocked && <Lock className="w-3 h-3 shrink-0" />}
                <span>اليوم {toArabicDigits(dayNum)}</span>
                <span className="opacity-80 text-[11px]">
                  ({OCEAN_DAY_SHORT_TAGS[dayNum]})
                </span>
              </button>
            );
          })}
        </div>

        {/* Slide Progress Indicator */}
        <div className="max-w-5xl mx-auto mt-2.5 flex items-center gap-3">
          <span
            data-testid="ocean-slide-progress-label"
            className="text-xs font-extrabold text-[#0C4A6E] shrink-0"
          >
            الشريحة {toArabicDigits(safeSlideIndex + 1)} من {toArabicDigits(slides.length)}
          </span>
          <div className="flex-1 h-2.5 rounded-full bg-sky-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#0369A1] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
          <span className="text-xs font-extrabold text-[#0369A1] shrink-0">
            {toArabicDigits(progressPercent)}%
          </span>
        </div>
      </header>

      {/* Main Scrollable Slide Stage */}
      <main
        ref={mainScrollRef}
        className="flex-1 min-h-0 scroll-area-touch px-3 sm:px-6 pt-3 sm:pt-6 pb-20 sm:pb-10"
      >
        {!isActiveDayAllowed ? (
          <div className="py-6">
            <AcademyDayGateNotice
              mode={gateMode}
              day={activeDay}
              subjectLabelAr="اللغة الإنجليزية — فصل المحيط"
              errorMessage={academySettingsError}
              onRetry={onRetryAcademySettings}
              onClose={onClose}
            />
          </div>
        ) : (
        <>
        <div className="max-w-5xl mx-auto space-y-4">
          {/* Audio Notice Banner */}
          {audioNotice && (
            <div
              role="status"
              data-testid="ocean-audio-notice"
              className="p-3.5 rounded-2xl border border-amber-300 bg-amber-50 text-amber-900 text-xs sm:text-sm font-bold flex items-center justify-between gap-3"
            >
              <span>{audioNotice}</span>
              <button
                type="button"
                onClick={() => setAudioNotice('')}
                className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-xs font-extrabold cursor-pointer shrink-0"
              >
                إغلاق
              </button>
            </div>
          )}

          {slideGuidance && (
            <div
              role="status"
              className="p-3.5 rounded-2xl border border-sky-300 bg-sky-50 text-[#0C4A6E] text-xs sm:text-sm font-bold"
            >
              {slideGuidance}
            </div>
          )}

          {englishTask.teacherNote && (
            <section
              data-testid="ocean-english-teacher-note"
              aria-label="ملاحظة المعلمة"
              className="p-4 rounded-2xl border-2 border-emerald-200 bg-emerald-50/90 text-emerald-950 space-y-1.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-extrabold">
                <span className="inline-flex items-center gap-2 text-emerald-900">
                  <MessageSquareText className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>ملاحظة المعلمة ({getTeacherNoteAuthorLabel(englishTask, 'ocean', 'english')})</span>
                </span>
                {(englishTask.noteUpdatedAt || englishTask.reviewedAt || englishTask.updatedAt) && (
                  <span className="text-xs font-bold text-emerald-800/80">
                    {formatArabicNoteDateTime(
                      englishTask.noteUpdatedAt || englishTask.reviewedAt || englishTask.updatedAt
                    )}
                  </span>
                )}
              </div>
              <p className="text-sm font-semibold leading-relaxed text-slate-900">
                {englishTask.teacherNote}
              </p>
            </section>
          )}

          <div className="flex items-center gap-2 text-sm font-extrabold text-[#0369A1]">
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>{currentSlide.titleAr}</span>
          </div>

          {currentSlide.kind === 'learn' && renderLearnSlide()}
          {currentSlide.kind === 'exercise' && renderExerciseSlide(currentSlide.exercise)}
          {currentSlide.kind === 'complete' && renderCompleteSlide()}
        </div>
        </>
        )}
      </main>

      {/* Bottom Slide Navigation Bar */}
      <footer className="shrink-0 bg-white border-t border-sky-200 px-3 sm:px-6 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="btn-ocean-prev-slide"
            disabled={!isActiveDayAllowed || safeSlideIndex === 0}
            onClick={handlePrevSlide}
            className={`min-h-[48px] px-4 sm:px-5 rounded-2xl border font-extrabold text-sm flex items-center gap-2 transition-colors ${
              !isActiveDayAllowed || safeSlideIndex === 0
                ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                : 'bg-white border-sky-300 hover:bg-sky-50 text-[#0C4A6E] cursor-pointer touch-manipulation'
            }`}
          >
            <ChevronRight className="w-4 h-4 shrink-0" />
            <span>السابق</span>
          </button>

          {/* Clickable Slide Step Dots */}
          <div className="flex items-center gap-1.5 overflow-x-auto px-1">
            {slides.map((s, idx) => {
              const isCurrent = idx === safeSlideIndex;
              const isDone = s.kind === 'exercise' && isExerciseComplete(s.exercise);
              const canJump =
                isActiveDayAllowed &&
                (isSupervisorPreview || idx <= safeSlideIndex || s.kind === 'learn');

              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!canJump}
                  aria-label={`الانتقال إلى ${s.titleAr}`}
                  onClick={() => {
                    if (canJump) {
                      setSlideGuidance('');
                      setSlideIndex(idx);
                    }
                  }}
                  className={`h-3 rounded-full transition-all ${
                    isCurrent
                      ? 'w-7 bg-[#0369A1]'
                      : isDone
                      ? 'w-3 bg-emerald-500'
                      : 'w-3 bg-sky-200'
                  } ${canJump ? 'cursor-pointer' : 'cursor-default'}`}
                />
              );
            })}
          </div>

          <button
            type="button"
            data-testid="btn-ocean-next-slide"
            disabled={!isActiveDayAllowed || safeSlideIndex >= slides.length - 1}
            onClick={handleNextSlide}
            className={`min-h-[48px] px-4 sm:px-5 rounded-2xl font-extrabold text-sm flex items-center gap-2 transition-colors ${
              !isActiveDayAllowed || safeSlideIndex >= slides.length - 1
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : 'bg-[#0369A1] hover:bg-[#0C4A6E] text-white cursor-pointer touch-manipulation'
            }`}
          >
            <span>التالي</span>
            <ChevronLeft className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </footer>
    </div>
  );
};
