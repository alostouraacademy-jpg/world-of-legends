import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bell,
  BookMarked,
  BookOpen,
  Calculator,
  CheckCircle2,
  ChevronLeft,
  CircleDashed,
  ClipboardList,
  Clock,
  GraduationCap,
  Languages,
  Lock,
  LogOut,
  MessageSquareText,
  Mic,
  RefreshCw,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ACADEMY_TAGLINE,
  CLASSROOMS,
  SUBJECT_LIST,
  TEN_DAY_CURRICULUM,
  formatArabicNoteDateTime,
  getEnglishDayLesson,
  getMathDayLesson,
  getStaffForAssignment,
  getStatusLabel,
  getTeacherNoteAuthorLabel,
  toArabicDigits,
} from '../data/academyData';
import { audioService } from '../services/audioService';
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
import type {
  AvatarConfig,
  BuildingId,
  ClassroomId,
  EnglishAutoAnswerPayload,
  MathAutoAnswerPayload,
  SpellingAccessSettings,
  StudentRecord,
  SubjectId,
  TaskProgress,
  TaskStatus,
} from '../types/academy';
import {
  getOpenAcademyDays,
  isAcademyDayAccessAllowed,
  type AcademyDayGateProps,
} from './AcademyDayGate';
import { BuildingActivityModal } from './BuildingActivityModal';
import { DailyTasksModal } from './DailyTasksModal';
import { HoneyEnglishLessonView } from './HoneyEnglishLessonView';
import { OceanEnglishLessonView } from './OceanEnglishLessonView';
import { YoungLearnersMathLessonView } from './YoungLearnersMathLessonView';
import { KG3MathLessonView } from './KG3MathLessonView';
import { SpellingLessonView, getSpellingEvaluationLabel } from './SpellingLessonView';
import { YoungLearnersNoorDay1LessonView } from './YoungLearnersNoorDay1LessonView';
import { YoungLearnersNoorLessonView } from './YoungLearnersNoorLessonView';
import { NoorKubraLessonView } from './NoorKubraLessonView';
import { EnglishKubraLessonView } from './EnglishKubraLessonView';
import { getSpellingDayLesson } from '../data/spellingCurriculum';
import {
  getYoungLearnersNoorDay1Config,
  isYoungLearnersNoorDay1,
} from '../data/noorYoungLearnersDay1';
import {
  getYoungLearnersNoorExtendedTitleAr,
  isYoungLearnersNoorExtendedDay,
} from '../data/noorYoungLearnersLetters';
import {
  getNoorKubraDayLesson,
  isNoorKubraDay,
} from '../data/noorKubraCurriculum';
import {
  getEnglishKubraDayLesson,
  isEnglishKubraClassroom,
  isEnglishKubraDay,
} from '../data/englishKubraCurriculum';
import {
  getUnseenEnglishKubraNotifications,
  getUnseenNoorNotifications,
  getUnseenSpellingNotifications,
  loadSeenEnglishKubraReviewsMap,
  loadSeenNoorReviewsMap,
  loadSeenSpellingReviewsMap,
  markNoorReviewSeen,
} from '../services/studentFirestoreService';

type NoorSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'noor' }
>['submission'];
type QuranSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'quran' }
>['submission'];
type SpellingSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'spelling' }
>['submission'];

const CORE_SUBJECT_IDS: ReadonlyArray<'english' | 'noor' | 'quran' | 'math'> = [
  'english',
  'noor',
  'quran',
  'math',
];

export interface ClassroomThemeConfig {
  id: ClassroomId;
  name: string;
  grade: string;
  paletteLabel: string;
  welcomeGreeting: string;
  subtitle: string;
  pageBgClass: string;
  headerBgClass: string;
  heroSurfaceClass: string;
  heroSubtextClass: string;
  accentButtonClass: string;
  activeDayClass: string;
  progressFillClass: string;
  sectionBorderClass: string;
  certificateFrameClass: string;
  artworkLabel: string;
}

export const CLASSROOM_THEMES: Record<ClassroomId, ClassroomThemeConfig> = {
  honey: {
    id: 'honey',
    name: CLASSROOMS.honey.name,
    grade: CLASSROOMS.honey.grade,
    paletteLabel: 'بني وذهبي',
    welcomeGreeting: 'مرحبًا بك يا بطل العسل الذهبي',
    subtitle: 'نتعلم كل يوم بمرح بين خلايا النحل والأزهار الذهبية',
    pageBgClass: 'bg-[#FFFDF7]',
    headerBgClass: 'bg-[#4E2609] text-amber-50 border-b border-amber-800/70',
    heroSurfaceClass:
      'bg-gradient-to-br from-[#5C2D0C] via-[#78350F] to-[#B45309] text-white border border-amber-400/40',
    heroSubtextClass: 'text-amber-100',
    accentButtonClass:
      'bg-amber-400 hover:bg-amber-300 text-[#451A03] border border-amber-200',
    activeDayClass: 'bg-[#78350F] text-amber-50 border-[#78350F] shadow-sm',
    progressFillClass: 'bg-amber-500',
    sectionBorderClass: 'border-amber-200/80',
    certificateFrameClass:
      'border-amber-400 bg-gradient-to-br from-amber-50 via-white to-orange-50/40',
    artworkLabel: 'تصميم خلايا النحل والأزهار لفصل العسل',
  },
  ocean: {
    id: 'ocean',
    name: CLASSROOMS.ocean.name,
    grade: CLASSROOMS.ocean.grade,
    paletteLabel: 'أزرق وتركواز',
    welcomeGreeting: 'مرحبًا بك في رحلة أبطال المحيط',
    subtitle: 'نكتشف دروسنا اليومية وسط الأمواج الزرقاء واللآلئ المضيئة',
    pageBgClass: 'bg-[#F4FBFE]',
    headerBgClass: 'bg-[#0C4A6E] text-white border-b border-cyan-700/60',
    heroSurfaceClass:
      'bg-gradient-to-br from-[#0369A1] via-[#0284C7] to-[#0D9488] text-white border border-cyan-300/40',
    heroSubtextClass: 'text-cyan-50',
    accentButtonClass:
      'bg-teal-300 hover:bg-teal-200 text-slate-950 border border-teal-100',
    activeDayClass: 'bg-teal-600 text-white border-teal-700 shadow-sm',
    progressFillClass: 'bg-teal-500',
    sectionBorderClass: 'border-cyan-200/90',
    certificateFrameClass:
      'border-teal-400 bg-gradient-to-br from-cyan-50 via-white to-sky-50',
    artworkLabel: 'تصميم بحري بالأمواج والمرجان لفصل المحيط',
  },
  fun: {
    id: 'fun',
    name: CLASSROOMS.fun.name,
    grade: CLASSROOMS.fun.grade,
    paletteLabel: 'وردي وأزرق',
    welcomeGreeting: 'أهلًا بك في مملكة المرح والإبداع',
    subtitle: 'أنشطة تفاعلية مبهجة وألوان جميلة تصنع يومًا مليئًا بالنجوم',
    pageBgClass: 'bg-[#FEF6FB]',
    headerBgClass: 'bg-[#1E3A8A] text-white border-b border-pink-400/50',
    heroSurfaceClass:
      'bg-gradient-to-br from-[#DB2777] via-[#C026D3] to-[#2563EB] text-white border border-pink-300/40',
    heroSubtextClass: 'text-pink-50',
    accentButtonClass:
      'bg-white hover:bg-pink-50 text-pink-700 border border-pink-200',
    activeDayClass: 'bg-pink-600 text-white border-pink-700 shadow-sm',
    progressFillClass: 'bg-pink-500',
    sectionBorderClass: 'border-pink-200/90',
    certificateFrameClass:
      'border-pink-400 bg-gradient-to-br from-pink-50 via-white to-blue-50',
    artworkLabel: 'تصميم ألعاب ورسومات مبهجة لفصل مملكة المرح',
  },
  train: {
    id: 'train',
    name: CLASSROOMS.train.name,
    grade: CLASSROOMS.train.grade,
    paletteLabel: 'أزرق وأبيض',
    welcomeGreeting: 'مرحبًا بك في محطة أبطال القطار',
    subtitle: 'ننطلق كل يوم من محطة جديدة نحو العلم والتميز والنجوم',
    pageBgClass: 'bg-[#F5F9FF]',
    headerBgClass: 'bg-[#1E40AF] text-white border-b border-blue-600',
    heroSurfaceClass:
      'bg-gradient-to-br from-[#1E3A8A] via-[#1D4ED8] to-[#0284C7] text-white border border-white/40',
    heroSubtextClass: 'text-blue-50',
    accentButtonClass:
      'bg-white hover:bg-blue-50 text-blue-900 border border-blue-200',
    activeDayClass: 'bg-blue-700 text-white border-blue-800 shadow-sm',
    progressFillClass: 'bg-blue-600',
    sectionBorderClass: 'border-blue-200/90',
    certificateFrameClass:
      'border-blue-400 bg-gradient-to-br from-blue-50 via-white to-slate-50',
    artworkLabel: 'تصميم قطار ومحطة لفصل القطار',
  },
};

export function getClassroomThemeConfig(
  classroomId: ClassroomId
): ClassroomThemeConfig {
  return CLASSROOM_THEMES[classroomId] ?? CLASSROOM_THEMES.honey;
}

export interface ClassroomSubjectButtonSpec {
  subjectId: SubjectId;
  buildingId: Exclude<BuildingId, 'castle' | 'heroes_arena'>;
  label: string;
  shortHint: string;
  cardSurfaceClass: string;
  iconBgClass: string;
  actionTextClass: string;
}

export const CLASSROOM_SUBJECT_BUTTONS: ClassroomSubjectButtonSpec[] = [
  {
    subjectId: 'english',
    buildingId: 'languages_tower',
    label: 'اللغة الإنجليزية',
    shortHint: 'الحروف والكلمات والنطق',
    cardSurfaceClass:
      'bg-white border-sky-200 hover:border-sky-500 hover:bg-sky-50/40',
    iconBgClass: 'bg-sky-100 text-sky-700',
    actionTextClass: 'text-sky-700',
  },
  {
    subjectId: 'noor',
    buildingId: 'reading_house',
    label: 'نور البيان',
    shortHint: 'القراءة والمقاطع والتسجيل',
    cardSurfaceClass:
      'bg-white border-amber-200 hover:border-amber-500 hover:bg-amber-50/40',
    iconBgClass: 'bg-amber-100 text-amber-800',
    actionTextClass: 'text-amber-800',
  },
  {
    subjectId: 'quran',
    buildingId: 'dome_of_light',
    label: 'القرآن الكريم',
    shortHint: 'الاستماع للمنشاوي والتسميع',
    cardSurfaceClass:
      'bg-white border-teal-200 hover:border-teal-600 hover:bg-teal-50/40',
    iconBgClass: 'bg-teal-100 text-teal-800',
    actionTextClass: 'text-teal-800',
  },
  {
    subjectId: 'math',
    buildingId: 'numbers_city',
    label: 'الرياضيات',
    shortHint: 'العدّ والأرقام والأنشطة',
    cardSurfaceClass:
      'bg-white border-violet-200 hover:border-violet-500 hover:bg-violet-50/40',
    iconBgClass: 'bg-violet-100 text-violet-700',
    actionTextClass: 'text-violet-700',
  },
];

export interface ClassroomHomeViewProps extends AcademyDayGateProps {
  student: StudentRecord;
  /** @deprecated Kept for backward compatibility; ignored operationally in favor of academySettings. */
  spellingSettings?: SpellingAccessSettings;
  /** @deprecated Kept for backward compatibility; ignored operationally in favor of academySettingsError. */
  spellingSettingsError?: string | null;
  /** @deprecated Kept for backward compatibility; ignored operationally in favor of onRetryAcademySettings. */
  onRetrySpellingSettings?: () => void;
  onUpdateAvatar: (avatar: AvatarConfig) => void | Promise<void>;
  onSelectDay: (day: number) => void | Promise<void>;
  onSubmitAutoTask: (
    subjectId: 'english' | 'math',
    answer: EnglishAutoAnswerPayload | MathAutoAnswerPayload,
    dayOverride?: number
  ) => Promise<AutoTaskSubmitResponse>;
  onSubmitManualTask: (
    subjectId: 'noor' | 'quran' | 'spelling' | 'english',
    submission: ManualTaskSubmitRequest['submission'],
    dayOverride?: number
  ) => Promise<ManualTaskSubmitResponse>;
  onUploadRecording: (
    subjectId: RecordingSubjectId,
    pending: PendingLocalRecording
  ) => Promise<RecordingUploadResponse>;
  onLogout: () => void;
}

const ClassroomArtwork: React.FC<{ classroomId: ClassroomId }> = ({
  classroomId,
}) => {
  if (classroomId === 'honey') {
    return (
      <svg
        viewBox="0 0 260 150"
        className="w-full max-w-[240px] h-auto shrink-0"
        aria-hidden="true"
      >
        <g opacity="0.22" fill="#FDE047" stroke="#F59E0B" strokeWidth="2">
          <polygon points="45,25 65,14 85,25 85,48 65,59 45,48" />
          <polygon points="88,25 108,14 128,25 128,48 108,59 88,48" />
          <polygon points="66,62 86,51 106,62 106,85 86,96 66,85" />
          <polygon points="109,62 129,51 149,62 149,85 129,96 109,85" />
        </g>
        {/* Golden Flowers */}
        <g transform="translate(36 104)">
          <circle cx="0" cy="-10" r="7" fill="#FDE68A" />
          <circle cx="10" cy="-2" r="7" fill="#FDE68A" />
          <circle cx="6" cy="9" r="7" fill="#FDE68A" />
          <circle cx="-6" cy="9" r="7" fill="#FDE68A" />
          <circle cx="-10" cy="-2" r="7" fill="#FDE68A" />
          <circle cx="0" cy="0" r="6" fill="#92400E" />
        </g>
        <g transform="translate(222 102)">
          <circle cx="0" cy="-9" r="6" fill="#FBBF24" />
          <circle cx="9" cy="-2" r="6" fill="#FBBF24" />
          <circle cx="5" cy="8" r="6" fill="#FBBF24" />
          <circle cx="-5" cy="8" r="6" fill="#FBBF24" />
          <circle cx="-9" cy="-2" r="6" fill="#FBBF24" />
          <circle cx="0" cy="0" r="5" fill="#78350F" />
        </g>
        {/* Friendly Bee */}
        <g transform="translate(178 55)">
          <ellipse cx="-10" cy="-14" rx="11" ry="8" fill="#FEF3C7" opacity="0.9" />
          <ellipse cx="6" cy="-14" rx="11" ry="8" fill="#FEF3C7" opacity="0.9" />
          <ellipse cx="0" cy="4" rx="26" ry="18" fill="#FBBF24" stroke="#451A03" strokeWidth="3" />
          <rect x="-10" y="-12" width="6" height="32" rx="3" fill="#451A03" />
          <rect x="4" y="-12" width="6" height="32" rx="3" fill="#451A03" />
          <circle cx="17" cy="0" r="2.5" fill="#451A03" />
          <path d="M13 7 Q17 11 21 7" stroke="#451A03" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  if (classroomId === 'ocean') {
    return (
      <svg
        viewBox="0 0 260 150"
        className="w-full max-w-[240px] h-auto shrink-0"
        aria-hidden="true"
      >
        <path
          d="M0 112 Q35 96 70 112 T140 112 T210 112 T260 112 L260 150 L0 150 Z"
          fill="#5EEAD4"
          opacity="0.28"
        />
        <path
          d="M0 126 Q40 114 80 126 T160 126 T240 126 L260 126 L260 150 L0 150 Z"
          fill="#E0F2FE"
          opacity="0.22"
        />
        {/* Coral */}
        <path
          d="M36 132 L36 90 M36 108 L22 95 M36 102 L50 88"
          stroke="#99F6E4"
          strokeWidth="6"
          strokeLinecap="round"
        />
        {/* Friendly Fish */}
        <g transform="translate(155 64)">
          <polygon points="-32,0 -50,-14 -50,14" fill="#5EEAD4" />
          <ellipse cx="0" cy="0" rx="34" ry="20" fill="#BAE6FD" stroke="#0C4A6E" strokeWidth="2.5" />
          <circle cx="17" cy="-4" r="3" fill="#0C4A6E" />
          <path d="M10 6 Q16 10 22 6" stroke="#0C4A6E" strokeWidth="2" fill="none" strokeLinecap="round" />
        </g>
        {/* Bubbles */}
        <circle cx="204" cy="40" r="6" fill="none" stroke="#BAE6FD" strokeWidth="2.5" />
        <circle cx="216" cy="24" r="4" fill="none" stroke="#99F6E4" strokeWidth="2" />
        <circle cx="94" cy="46" r="5" fill="none" stroke="#BAE6FD" strokeWidth="2" />
      </svg>
    );
  }

  if (classroomId === 'fun') {
    return (
      <svg
        viewBox="0 0 260 150"
        className="w-full max-w-[240px] h-auto shrink-0"
        aria-hidden="true"
      >
        {/* Festive Bunting */}
        <path d="M18 22 Q130 48 242 22" stroke="#FBCFE8" strokeWidth="2.5" fill="none" />
        <polygon points="44,27 64,29 54,48" fill="#F9A8D4" />
        <polygon points="88,33 108,35 98,54" fill="#93C5FD" />
        <polygon points="134,35 154,34 144,54" fill="#FDE68A" />
        <polygon points="180,32 200,28 190,48" fill="#F9A8D4" />
        {/* Playful Toy Blocks */}
        <g transform="translate(46 82)">
          <rect x="0" y="20" width="38" height="38" rx="8" fill="#DBEAFE" stroke="#1D4ED8" strokeWidth="2.5" />
          <rect x="44" y="20" width="38" height="38" rx="8" fill="#FCE7F3" stroke="#BE185D" strokeWidth="2.5" />
          <rect x="22" y="-14" width="38" height="38" rx="8" fill="#FFFFFF" stroke="#2563EB" strokeWidth="2.5" />
          <text x="41" y="12" textAnchor="middle" fill="#BE185D" fontSize="18" fontWeight="800">★</text>
        </g>
        {/* Balloons */}
        <g transform="translate(194 74)">
          <line x1="-14" y1="16" x2="-14" y2="54" stroke="#FCE7F3" strokeWidth="2" />
          <ellipse cx="-14" cy="-2" rx="16" ry="20" fill="#F472B6" stroke="#FFFFFF" strokeWidth="2" />
          <line x1="18" y1="22" x2="18" y2="58" stroke="#DBEAFE" strokeWidth="2" />
          <ellipse cx="18" cy="4" rx="15" ry="19" fill="#60A5FA" stroke="#FFFFFF" strokeWidth="2" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 260 150"
      className="w-full max-w-[240px] h-auto shrink-0"
      aria-hidden="true"
    >
      {/* Railway Track */}
      <line x1="12" y1="126" x2="248" y2="126" stroke="#DBEAFE" strokeWidth="4" strokeLinecap="round" />
      <g stroke="#93C5FD" strokeWidth="3">
        <line x1="30" y1="126" x2="30" y2="134" />
        <line x1="65" y1="126" x2="65" y2="134" />
        <line x1="100" y1="126" x2="100" y2="134" />
        <line x1="135" y1="126" x2="135" y2="134" />
        <line x1="170" y1="126" x2="170" y2="134" />
        <line x1="205" y1="126" x2="205" y2="134" />
      </g>
      {/* Steam Puffs */}
      <circle cx="192" cy="34" r="10" fill="#FFFFFF" opacity="0.7" />
      <circle cx="212" cy="24" r="13" fill="#FFFFFF" opacity="0.55" />
      {/* Train Coach */}
      <rect x="28" y="64" width="84" height="48" rx="10" fill="#FFFFFF" stroke="#1E40AF" strokeWidth="3" />
      <rect x="38" y="74" width="24" height="18" rx="4" fill="#BFDBFE" />
      <rect x="74" y="74" width="24" height="18" rx="4" fill="#BFDBFE" />
      <line x1="112" y1="98" x2="126" y2="98" stroke="#DBEAFE" strokeWidth="5" />
      {/* Train Engine */}
      <rect x="126" y="54" width="92" height="58" rx="12" fill="#FFFFFF" stroke="#1E40AF" strokeWidth="3" />
      <rect x="132" y="40" width="42" height="22" rx="6" fill="#DBEAFE" stroke="#1E40AF" strokeWidth="2.5" />
      <rect x="184" y="38" width="16" height="18" rx="4" fill="#93C5FD" stroke="#1E40AF" strokeWidth="2" />
      <rect x="140" y="62" width="26" height="20" rx="4" fill="#2563EB" />
      <circle cx="216" cy="84" r="6" fill="#FDE68A" />
      {/* Wheels */}
      <circle cx="52" cy="116" r="10" fill="#1E3A8A" stroke="#FFFFFF" strokeWidth="3" />
      <circle cx="90" cy="116" r="10" fill="#1E3A8A" stroke="#FFFFFF" strokeWidth="3" />
      <circle cx="148" cy="116" r="11" fill="#1E3A8A" stroke="#FFFFFF" strokeWidth="3" />
      <circle cx="194" cy="116" r="11" fill="#1E3A8A" stroke="#FFFFFF" strokeWidth="3" />
    </svg>
  );
};

function renderSubjectIcon(subjectId: SubjectId) {
  switch (subjectId) {
    case 'english':
      return <Languages className="w-7 h-7" />;
    case 'noor':
      return <BookOpen className="w-7 h-7" />;
    case 'quran':
      return <BookMarked className="w-7 h-7" />;
    case 'math':
      return <Calculator className="w-7 h-7" />;
    case 'spelling':
      return <BookOpen className="w-7 h-7" />;
    default:
      return <BookOpen className="w-7 h-7" />;
  }
}

function renderTaskStatusBadge(status: TaskStatus) {
  if (status === 'auto_approved' || status === 'teacher_approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>معتمد</span>
      </span>
    );
  }
  if (status === 'needs_practice') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700">
        <MessageSquareText className="w-4 h-4 shrink-0" />
        <span>يحتاج تدريبًا</span>
      </span>
    );
  }
  if (status === 're_record_requested') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-700">
        <RefreshCw className="w-4 h-4 shrink-0" />
        <span>مطلوب إعادة التسجيل</span>
      </span>
    );
  }
  if (status === 'pending_review') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700">
        <Clock className="w-4 h-4 shrink-0" />
        <span>بانتظار المعلمة</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
      <CircleDashed className="w-4 h-4 shrink-0" />
      <span>لم يبدأ</span>
    </span>
  );
}

function getSubjectTodaySummary(
  dayIndex: number,
  subjectId: SubjectId,
  classroomId: ClassroomId
): string {
  if (subjectId === 'english' && classroomId === 'honey') {
    const honeyLesson = getEnglishDayLesson('honey', dayIndex);
    if (honeyLesson.targetItem) {
      return `حرف ${honeyLesson.targetItem.letter} / ${honeyLesson.targetItem.lowercase} — ${honeyLesson.targetItem.word} (${honeyLesson.targetItem.arabicMeaning})`;
    }
    return honeyLesson.titleAr;
  }

  if (subjectId === 'english' && classroomId === 'ocean') {
    return getEnglishDayLesson('ocean', dayIndex).titleAr;
  }

  if (
    subjectId === 'math' &&
    (classroomId === 'honey' || classroomId === 'ocean')
  ) {
    return getMathDayLesson(classroomId, dayIndex).titleAr;
  }

  const curriculum =
    TEN_DAY_CURRICULUM.find((d) => d.day === dayIndex) || TEN_DAY_CURRICULUM[0];
  switch (subjectId) {
    case 'english':
      if (isEnglishKubraDay(classroomId, dayIndex)) {
        const kubraLesson = getEnglishKubraDayLesson(dayIndex);
        if (kubraLesson) {
          return `${kubraLesson.titleAr} — ${kubraLesson.words
            .map((w) => w.word)
            .join(' · ')}`;
        }
      }
      return `حرف ${curriculum.english.letter} — ${curriculum.english.word} (${curriculum.english.arabicMeaning})`;
    case 'noor':
      if (isYoungLearnersNoorDay1(classroomId, dayIndex)) {
        return getYoungLearnersNoorDay1Config(classroomId).titleAr;
      }
      if (isYoungLearnersNoorExtendedDay(classroomId, dayIndex)) {
        return (
          getYoungLearnersNoorExtendedTitleAr(classroomId, dayIndex) ??
          curriculum.noor.lessonTitle
        );
      }
      if (isNoorKubraDay(classroomId, dayIndex)) {
        return getNoorKubraDayLesson(dayIndex)?.titleAr ?? curriculum.noor.lessonTitle;
      }
      return `${curriculum.noor.lessonTitle} · ${curriculum.noor.sampleWord}`;
    case 'quran':
      return `${curriculum.quran.surahName} (${curriculum.quran.ayahRange})`;
    case 'math':
      return curriculum.math.title;
    case 'spelling':
      return (
        getSpellingDayLesson(classroomId, dayIndex)?.titleAr ??
        `درس التهجي — اليوم ${toArabicDigits(dayIndex)}`
      );
    default:
      return 'درس تعليمي تفاعلي';
  }
}

function getRecordingStatusSummary(
  subjectId: SubjectId,
  task: TaskProgress,
  classroomId?: ClassroomId,
  dayIndex?: number
): string | null {
  const isEnglishKubra =
    subjectId === 'english' &&
    classroomId !== undefined &&
    dayIndex !== undefined &&
    isEnglishKubraDay(classroomId, dayIndex);
  if (subjectId !== 'noor' && subjectId !== 'quran' && !isEnglishKubra) {
    return null;
  }
  if (task.recording?.hasRecording) {
    const secs = Math.max(1, Math.round(task.recording.durationSec || 0));
    return `تم حفظ التسجيل الصوتي (${toArabicDigits(secs)} ث)`;
  }
  return subjectId === 'quran'
    ? 'يتطلب تسجيل تسميع صوتي قبل الإرسال'
    : 'يمكن إضافة تسجيل قراءة صوتي للمعلمة';
}

export const ClassroomHomeView: React.FC<ClassroomHomeViewProps> = ({
  student,
  academySettings,
  academySettingsLoaded,
  academySettingsError = null,
  onRetryAcademySettings,
  isSupervisorPreview,
  onUpdateAvatar,
  onSelectDay,
  onSubmitAutoTask,
  onSubmitManualTask,
  onUploadRecording,
  onLogout,
}) => {
  const gateProps: AcademyDayGateProps = {
    academySettings,
    academySettingsLoaded,
    academySettingsError,
    onRetryAcademySettings,
    isSupervisorPreview,
  };
  const isSettingsLoading =
    academySettingsLoaded === false && !academySettingsError;
  const hasSettingsError = Boolean(academySettingsError);
  const openDays = getOpenAcademyDays(gateProps);
  const hasAnyOpenDay = openDays.length > 0;

  const [activeBuilding, setActiveBuilding] = useState<BuildingId | null>(null);
  const [englishKubraInitialDay, setEnglishKubraInitialDay] = useState<
    number | undefined
  >(undefined);
  const [showSpellingLesson, setShowSpellingLesson] = useState(false);
  const [spellingInitialDay, setSpellingInitialDay] = useState<number | undefined>(
    undefined
  );
  const [showDailyBoard, setShowDailyBoard] = useState(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => audioService.getMuted());
  const [seenSpellingReviews, setSeenSpellingReviews] = useState<
    Record<number, string>
  >(() => loadSeenSpellingReviewsMap(student.id));
  const [seenNoorReviews, setSeenNoorReviews] = useState<
    Record<number, string>
  >(() => loadSeenNoorReviewsMap(student.id));
  const [seenEnglishKubraReviews, setSeenEnglishKubraReviews] = useState<
    Record<number, string>
  >(() => loadSeenEnglishKubraReviewsMap(student.id));

  useEffect(() => {
    setIsMuted(audioService.getMuted());
  }, []);

  useEffect(() => {
    setSeenSpellingReviews(loadSeenSpellingReviewsMap(student.id));
    setSeenNoorReviews(loadSeenNoorReviewsMap(student.id));
    setSeenEnglishKubraReviews(loadSeenEnglishKubraReviewsMap(student.id));
  }, [student.id]);

  // Automatically resolved from authenticated student's classroomId only — never switchable
  const theme = getClassroomThemeConfig(student.classroomId);
  const rawRequestedDay = Math.max(1, Math.min(10, student.currentDay || 1));
  const isRequestedDayOpen = isAcademyDayAccessAllowed(rawRequestedDay, gateProps);
  const effectiveDayIndex = isRequestedDayOpen
    ? rawRequestedDay
    : openDays.length > 0
    ? openDays[openDays.length - 1]
    : null;
  const isActiveDayOpen = effectiveDayIndex !== null;
  const dayIndex = effectiveDayIndex ?? rawRequestedDay;
  const effectiveStudent: StudentRecord =
    effectiveDayIndex !== null && effectiveDayIndex !== student.currentDay
      ? { ...student, currentDay: effectiveDayIndex }
      : student;
  const curriculum =
    TEN_DAY_CURRICULUM.find((d) => d.day === dayIndex) || TEN_DAY_CURRICULUM[0];
  const dayTasks = student.days[dayIndex] || student.days[1];
  const formatOpenDaysSummary = () =>
    openDays.map((d) => toArabicDigits(d)).join('، ');

  const unseenSpellingNotifications = getUnseenSpellingNotifications(
    student,
    seenSpellingReviews
  );
  const unseenNoorNotifications = getUnseenNoorNotifications(
    student,
    seenNoorReviews
  );
  const unseenEnglishKubraNotifications = getUnseenEnglishKubraNotifications(
    student,
    seenEnglishKubraReviews
  );
  const hasUnseenYoungLearnersNoorDay1 = unseenNoorNotifications.some((n) =>
    isYoungLearnersNoorDay1(student.classroomId, n.day)
  );

  // Keep 4-core-subject progress counters strictly separate from Spelling
  const dayCompletedCount = CORE_SUBJECT_IDS.filter((subjId) => {
    const status = dayTasks?.[subjId]?.status;
    return status === 'auto_approved' || status === 'teacher_approved';
  }).length;

  const daySubmittedCount = CORE_SUBJECT_IDS.filter((subjId) => {
    const status = dayTasks?.[subjId]?.status;
    return (
      status === 'auto_approved' ||
      status === 'teacher_approved' ||
      status === 'pending_review'
    );
  }).length;

  const totalApprovedCount = Object.values(student.days).reduce(
    (sum, dayMap) =>
      sum +
      CORE_SUBJECT_IDS.filter((subjId) => {
        const st = dayMap[subjId]?.status;
        return st === 'auto_approved' || st === 'teacher_approved';
      }).length,
    0
  );

  const dayProgressPercent = Math.round((dayCompletedCount / 4) * 100);
  const prevDayCompletedRef = useRef<number>(dayCompletedCount);
  const prevDayIndexRef = useRef<number>(dayIndex);
  const prevStudentIdRef = useRef<string>(student.id);
  const playedSessionWelcomeForStudentRef = useRef<string | null>(null);
  const hasPlayedReadinessRef = useRef<string | null>(null);
  const prevBadgesCountRef = useRef<number>(student.badges.length);
  const prevBadgesStudentRef = useRef<string>(student.id);
  const prevManualStatusesRef = useRef<{
    studentId: string;
    day: number;
    noor: TaskStatus;
    quran: TaskStatus;
    englishKubra: TaskStatus;
  }>({
    studentId: student.id,
    day: dayIndex,
    noor: dayTasks?.noor?.status ?? 'not_started',
    quran: dayTasks?.quran?.status ?? 'not_started',
    englishKubra: isEnglishKubraClassroom(student.classroomId)
      ? dayTasks?.english?.status ?? 'not_started'
      : 'not_started',
  });
  const pendingHomeApprovalRef = useRef<boolean>(false);
  const announcedSpellingApprovalKeysRef = useRef<Set<string>>(new Set());

  const isHomeScreenVisible =
    !activeBuilding && !showSpellingLesson && !showDailyBoard;

  // 1. Automatic classroom welcome once per student session (sequential after academy_welcome)
  useEffect(() => {
    if (playedSessionWelcomeForStudentRef.current === student.id) return;
    if (!isHomeScreenVisible) return;
    playedSessionWelcomeForStudentRef.current = student.id;
    audioService.playCatalogClip('classroom_welcome', {
      dedupeWindowMs: 2500,
    });
  }, [student.id, isHomeScreenVisible]);

  // 2. Complete lesson celebration when all 4 daily core tasks become approved
  useEffect(() => {
    if (
      prevStudentIdRef.current !== student.id ||
      prevDayIndexRef.current !== dayIndex
    ) {
      prevStudentIdRef.current = student.id;
      prevDayIndexRef.current = dayIndex;
      prevDayCompletedRef.current = dayCompletedCount;
      return;
    }
    if (prevDayCompletedRef.current < 4 && dayCompletedCount === 4) {
      audioService.playCatalogClip('complete_lesson');
    }
    prevDayCompletedRef.current = dayCompletedCount;
  }, [student.id, dayCompletedCount, dayIndex]);

  // 3. Milestone-only legend_progress when student earns a new badge
  useEffect(() => {
    if (prevBadgesStudentRef.current !== student.id) {
      prevBadgesStudentRef.current = student.id;
      prevBadgesCountRef.current = student.badges.length;
      return;
    }
    if (
      student.badges.length > prevBadgesCountRef.current &&
      isHomeScreenVisible
    ) {
      audioService.playCatalogClip('legend_progress', {
        dedupeWindowMs: 3000,
      });
    }
    prevBadgesCountRef.current = student.badges.length;
  }, [student.id, student.badges.length, isHomeScreenVisible]);

  // 4. Visible-only teacher_approval (never fires in background while modals/lessons are open)
  useEffect(() => {
    const currNoorStatus = dayTasks?.noor?.status ?? 'not_started';
    const currQuranStatus = dayTasks?.quran?.status ?? 'not_started';
    const currEnglishKubraStatus = isEnglishKubraClassroom(student.classroomId)
      ? dayTasks?.english?.status ?? 'not_started'
      : 'not_started';
    const prev = prevManualStatusesRef.current;

    if (prev.studentId !== student.id || prev.day !== dayIndex) {
      prevManualStatusesRef.current = {
        studentId: student.id,
        day: dayIndex,
        noor: currNoorStatus,
        quran: currQuranStatus,
        englishKubra: currEnglishKubraStatus,
      };
      pendingHomeApprovalRef.current = false;
    } else {
      const noorNewlyApproved =
        prev.noor !== 'teacher_approved' && currNoorStatus === 'teacher_approved';
      const quranNewlyApproved =
        prev.quran !== 'teacher_approved' && currQuranStatus === 'teacher_approved';
      const englishKubraNewlyApproved =
        prev.englishKubra !== 'teacher_approved' &&
        currEnglishKubraStatus === 'teacher_approved';
      if (noorNewlyApproved || quranNewlyApproved || englishKubraNewlyApproved) {
        pendingHomeApprovalRef.current = true;
      }
      prevManualStatusesRef.current = {
        studentId: student.id,
        day: dayIndex,
        noor: currNoorStatus,
        quran: currQuranStatus,
        englishKubra: currEnglishKubraStatus,
      };
    }

    if (!isHomeScreenVisible) return;

    const unseenMastered = unseenSpellingNotifications.find(
      (n) => n.evaluation === 'mastered'
    );
    const unseenNoorApproved = unseenNoorNotifications.find(
      (n) => n.evaluation === 'mastered' || n.status === 'teacher_approved'
    );
    const unseenEnglishKubraApproved = unseenEnglishKubraNotifications.find(
      (n) => n.status === 'teacher_approved'
    );
    const unseenKey = unseenMastered
      ? `${student.id}:spelling:${unseenMastered.day}:${unseenMastered.reviewedAt}`
      : unseenNoorApproved
      ? `${student.id}:noor:${unseenNoorApproved.day}:${unseenNoorApproved.reviewedAt}`
      : unseenEnglishKubraApproved
      ? `${student.id}:english:${unseenEnglishKubraApproved.day}:${unseenEnglishKubraApproved.reviewedAt}`
      : null;

    if (unseenKey && !announcedSpellingApprovalKeysRef.current.has(unseenKey)) {
      announcedSpellingApprovalKeysRef.current.add(unseenKey);
      pendingHomeApprovalRef.current = false;
      audioService.playCatalogClip('teacher_approval', {
        dedupeWindowMs: 3000,
      });
      return;
    }

    if (pendingHomeApprovalRef.current) {
      pendingHomeApprovalRef.current = false;
      audioService.playCatalogClip('teacher_approval', {
        dedupeWindowMs: 3000,
      });
    }
  }, [
    student.id,
    student.classroomId,
    dayIndex,
    dayTasks?.noor?.status,
    dayTasks?.quran?.status,
    dayTasks?.english?.status,
    unseenSpellingNotifications,
    unseenNoorNotifications,
    unseenEnglishKubraNotifications,
    isHomeScreenVisible,
  ]);

  const handleOpenDailyBoard = () => {
    audioService.playClick();
    if (hasPlayedReadinessRef.current !== student.id) {
      hasPlayedReadinessRef.current = student.id;
      audioService.playCatalogClip('readiness_check', {
        dedupeWindowMs: 3000,
      });
    }
    setShowDailyBoard(true);
  };

  const handleToggleMute = () => {
    const next = !audioService.getMuted();
    audioService.setMuted(next);
    setIsMuted(audioService.getMuted());
  };

  const handleLogoutClick = () => {
    recordingService.clearSessionResources();
    audioService.stopAll();
    onLogout();
  };

  const handleOpenBuilding = (buildingId: BuildingId) => {
    if (buildingId === 'castle') return;
    if (buildingId !== 'heroes_arena' && !isActiveDayOpen) return;
    audioService.playClick();
    setActiveBuilding(buildingId);
  };

  return (
    <div
      className={`min-h-screen ${theme.pageBgClass} text-slate-900 flex flex-col`}
      data-classroom-theme={theme.id}
    >
      {/* Top Single-Row Compact Header */}
      <header className={`sticky top-0 z-30 ${theme.headerBgClass} shadow-sm`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="min-w-0 flex items-center gap-2.5">
            <GraduationCap className="w-6 h-6 shrink-0" />
            <span className="text-base sm:text-lg font-extrabold font-display truncate">
              أكاديمية الأسطورة العالمية
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-sm font-bold tabular-nums pl-2">
              <Star className="w-4 h-4 text-amber-300 fill-amber-300 shrink-0" />
              <span>{toArabicDigits(student.stars)} نجمة</span>
            </div>

            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden md:inline">
                {isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleLogoutClick}
              aria-label="تسجيل الخروج"
              className="min-h-[44px] px-3.5 rounded-xl bg-white/15 hover:bg-rose-600 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">خروج</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-8">
        {/* 1. Classroom Hero Identity Banner (Locked to student.classroomId) */}
        <section
          aria-label="الترحيب وهوية الفصل"
          className={`rounded-3xl p-5 sm:p-8 shadow-md ${theme.heroSurfaceClass}`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div
                className={`flex flex-wrap items-center gap-2 text-xs sm:text-sm font-bold ${theme.heroSubtextClass}`}
              >
                <span>{theme.name}</span>
                <span aria-hidden="true">·</span>
                <span>المرحلة: {theme.grade}</span>
                <span aria-hidden="true">·</span>
                <span>اليوم {toArabicDigits(dayIndex)} من ١٠</span>
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold font-display leading-snug text-balance">
                {theme.welcomeGreeting}، {student.name}
              </h1>

              <p className={`text-sm sm:text-base leading-relaxed ${theme.heroSubtextClass}`}>
                {theme.subtitle}
              </p>

              {/* Compact Core Metrics Strip (Unboxed typographic discipline + clear contrast) */}
              <div className="pt-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm sm:text-base font-bold tabular-nums">
                <div className="flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-300 fill-amber-300 shrink-0" />
                  <span>{toArabicDigits(student.stars)} نجمة</span>
                </div>
                <span aria-hidden="true" className="opacity-50">
                  |
                </span>
                <div>
                  إنجاز اليوم: {toArabicDigits(dayCompletedCount)} من ٤ واجبات
                </div>
                <span aria-hidden="true" className="opacity-50 hidden sm:inline">
                  |
                </span>
                <div>
                  إجمالي المعتمد: {toArabicDigits(totalApprovedCount)} / ٤٠
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleOpenDailyBoard}
                  className={`min-h-[48px] px-5 py-2.5 rounded-2xl font-extrabold text-sm sm:text-base flex items-center gap-2 shadow-sm transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap ${theme.accentButtonClass}`}
                >
                  <ClipboardList className="w-5 h-5 shrink-0" />
                  <span>عرض خطة اليوم وواجباتي</span>
                </button>
              </div>
            </div>

            <div
              className="flex items-center justify-center md:justify-end"
              title={theme.artworkLabel}
            >
              <ClassroomArtwork classroomId={theme.id} />
            </div>
          </div>

          {/* Current Day Progress Bar */}
          <div className="mt-6 pt-4 border-t border-white/20 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm font-bold">
              <span>
                عنوان رحلة اليوم {toArabicDigits(dayIndex)}: {curriculum.themeTitle}
              </span>
              <div className="flex items-center gap-2">
                <span className="tabular-nums">
                  {toArabicDigits(dayProgressPercent)}٪
                </span>
              </div>
            </div>
            <div className="w-full h-3 rounded-full bg-black/20 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${theme.progressFillClass}`}
                style={{ width: `${dayProgressPercent}%` }}
              />
            </div>
          </div>
        </section>

        {/* Central Academy Day Status Banner (Loading / Error / All Closed) */}
        {(isSettingsLoading || hasSettingsError || !hasAnyOpenDay) && (
          <div
            role={hasSettingsError ? 'alert' : 'status'}
            data-academy-settings-status={
              isSettingsLoading
                ? 'loading'
                : hasSettingsError
                ? 'error'
                : 'all_closed'
            }
            className={`rounded-3xl border-2 px-5 py-4 flex flex-wrap items-center justify-between gap-3 ${
              hasSettingsError
                ? 'bg-rose-50 border-rose-300 text-rose-900'
                : isSettingsLoading
                ? 'bg-sky-50 border-sky-200 text-sky-900'
                : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
          >
            <div className="flex items-start gap-3 text-xs sm:text-sm font-bold leading-relaxed">
              {hasSettingsError ? (
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              ) : isSettingsLoading ? (
                <RefreshCw className="w-5 h-5 text-sky-600 shrink-0 mt-0.5 animate-spin" />
              ) : (
                <Lock className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
              )}
              <div>
                {isSettingsLoading
                  ? 'جارٍ التحقق من حالة فتح الأيام الدراسية من السحابة...'
                  : hasSettingsError
                  ? academySettingsError ||
                    'تعذر تحميل حالة فتح الأيام الدراسية حاليًا — تبقى جميع الدروس مغلقة احتياطيًا لحين إعادة الاتصال.'
                  : 'جميع الأيام الدراسية مغلقة حاليًا بانتظار فتحها من المشرفة العامة. جميع نجومك وتسجيلاتك وتقييماتك محفوظة بأمان.'}
              </div>
            </div>
            {hasSettingsError && onRetryAcademySettings && (
              <button
                type="button"
                data-academy-settings-retry="true"
                onClick={onRetryAcademySettings}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 shadow-xs"
              >
                <RefreshCw className="w-4 h-4" />
                <span>إعادة المحاولة</span>
              </button>
            )}
          </div>
        )}

        {/* 2. 10-Day Selector Strip */}
        <section
          aria-label="اختيار اليوم الدراسي"
          className={`bg-white rounded-3xl p-4 sm:p-5 border ${theme.sectionBorderClass} shadow-xs space-y-3`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 font-display">
              الأيام التعليمية (١ – ١٠)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              {isSettingsLoading
                ? 'جارٍ مزامنة الأيام المفتوحة من المشرفة العامة...'
                : hasSettingsError
                ? 'تبقى الأيام مغلقة مؤقتًا حتى يتم التحقق من الاتصال'
                : hasAnyOpenDay
                ? `الأيام المفتوحة الآن: ${formatOpenDaysSummary()}`
                : 'لا توجد أيام مفتوحة حاليًا — بانتظار فتحها من المشرفة العامة'}
            </p>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {TEN_DAY_CURRICULUM.map((d) => {
              const isDayOpen = isAcademyDayAccessAllowed(d.day, gateProps);
              const isSelected = isDayOpen && d.day === effectiveDayIndex;
              const dTasks = student.days[d.day];
              const doneCount = dTasks
                ? CORE_SUBJECT_IDS.filter((subjId) => {
                    const st = dTasks[subjId]?.status;
                    return st === 'auto_approved' || st === 'teacher_approved';
                  }).length
                : 0;
              return (
                <button
                  key={d.day}
                  type="button"
                  disabled={!isDayOpen}
                  aria-disabled={!isDayOpen}
                  data-home-day={d.day}
                  data-day-locked={!isDayOpen ? 'true' : 'false'}
                  onClick={() => {
                    if (!isDayOpen) return;
                    audioService.playClick();
                    void onSelectDay(d.day);
                  }}
                  aria-pressed={isSelected}
                  className={`min-h-[46px] px-4 py-2 rounded-2xl border text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-colors tabular-nums inline-flex items-center gap-1.5 ${
                    !isDayOpen
                      ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                      : isSelected
                      ? `${theme.activeDayClass} cursor-pointer`
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer'
                  }`}
                >
                  {!isDayOpen && <Lock className="w-3.5 h-3.5 shrink-0" />}
                  <span>
                    اليوم {toArabicDigits(d.day)} ({toArabicDigits(doneCount)}/٤)
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Four Large Subject Buttons */}
        <section aria-label="المواد التعليمية" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
                {isActiveDayOpen
                  ? `المواد الدراسية — اليوم ${toArabicDigits(dayIndex)}`
                  : 'المواد الدراسية'}
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                {isActiveDayOpen
                  ? 'اضغط على المادة التي تريد البدء بها الآن'
                  : isSettingsLoading
                  ? 'جارٍ التحقق من حالة فتح الأيام الدراسية...'
                  : hasSettingsError
                  ? 'تعذر التحقق من فتح الأيام — اضغط «إعادة المحاولة» بالأعلى'
                  : 'المواد مغلقة حاليًا بانتظار فتح اليوم من المشرفة العامة'}
              </p>
            </div>
            <div className="text-xs sm:text-sm font-bold text-slate-600 tabular-nums">
              أُرسل أو أُنجز: {toArabicDigits(daySubmittedCount)} من ٤ مواد
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
            {CLASSROOM_SUBJECT_BUTTONS.map((btn) => {
              const task = dayTasks?.[btn.subjectId] ?? { status: 'not_started' };
              const teacher = getStaffForAssignment(
                student.classroomId,
                btn.subjectId
              );
              const todaySummary = isActiveDayOpen
                ? getSubjectTodaySummary(
                    dayIndex,
                    btn.subjectId,
                    student.classroomId
                  )
                : isSettingsLoading
                ? 'جارٍ التحقق من حالة فتح اليوم...'
                : hasSettingsError
                ? 'تعذر التحقق من حالة فتح اليوم حاليًا'
                : 'مغلق حاليًا بانتظار فتح اليوم من المشرفة العامة';

              return (
                <button
                  key={btn.subjectId}
                  type="button"
                  disabled={!isActiveDayOpen}
                  aria-disabled={!isActiveDayOpen}
                  data-subject-button={btn.subjectId}
                  data-subject-locked={!isActiveDayOpen ? 'true' : 'false'}
                  onClick={() => handleOpenBuilding(btn.buildingId)}
                  className={`group text-right w-full min-h-[156px] p-5 sm:p-6 rounded-3xl border-2 transition-all shadow-xs flex flex-col justify-between gap-4 ${
                    isActiveDayOpen
                      ? `active:scale-[0.99] cursor-pointer ${btn.cardSurfaceClass}`
                      : 'bg-slate-50 border-slate-200 text-slate-500 cursor-not-allowed opacity-85'
                  }`}
                >
                  <div className="flex items-start justify-between gap-4 w-full">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div
                        className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                          isActiveDayOpen
                            ? btn.iconBgClass
                            : 'bg-slate-200 text-slate-500'
                        }`}
                      >
                        {isActiveDayOpen ? (
                          renderSubjectIcon(btn.subjectId)
                        ) : (
                          <Lock className="w-6 h-6" />
                        )}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
                          {btn.label}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 font-medium">
                          {todaySummary}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 w-full flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1 min-w-0 flex-1">
                      {renderTaskStatusBadge(task.status)}
                      <div className="text-xs text-slate-500">
                        {teacher ? `المعلمة: ${teacher.name}` : 'تقييم واعتماد تلقائي'}
                      </div>
                      {task.teacherNote && (
                        <div className="mt-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs space-y-0.5">
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-extrabold text-emerald-800">
                            <span>
                              ملاحظة المعلمة ({getTeacherNoteAuthorLabel(task, student.classroomId, btn.subjectId)})
                            </span>
                            {(task.noteUpdatedAt || task.reviewedAt || task.updatedAt) && (
                              <span className="text-emerald-700/80 font-bold">
                                {formatArabicNoteDateTime(
                                  task.noteUpdatedAt || task.reviewedAt || task.updatedAt
                                )}
                              </span>
                            )}
                          </div>
                          <p className="font-semibold text-slate-800 line-clamp-2">
                            {task.teacherNote}
                          </p>
                        </div>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1 text-sm font-extrabold whitespace-nowrap ${
                        isActiveDayOpen ? btn.actionTextClass : 'text-slate-500'
                      }`}
                    >
                      {isActiveDayOpen ? (
                        <>
                          <span>افتح الدرس</span>
                          <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
                        </>
                      ) : (
                        <>
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>
                            {isSettingsLoading
                              ? 'جارٍ التحقق...'
                              : hasSettingsError
                              ? 'تعذر التحقق'
                              : 'مغلق حاليًا'}
                          </span>
                        </>
                      )}
                    </span>
                  </div>
                </button>
              );
            })}

            {/* Unified Unseen Noor Al-Bayan Review Notifications (All Days & Classrooms) */}
            {unseenNoorNotifications.length > 0 && (
              <div
                data-noor-unseen-notifications="true"
                {...(hasUnseenYoungLearnersNoorDay1
                  ? { 'data-noor-day1-unseen-notification': 'true' }
                  : {})}
                className="sm:col-span-2 p-4 sm:p-5 rounded-3xl border-2 border-amber-300 bg-amber-50/90 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-amber-950">
                  <Bell className="w-5 h-5 text-amber-700 shrink-0" />
                  <span>
                    لديك تقييم جديد من معلمة نور البيان (
                    {toArabicDigits(unseenNoorNotifications.length)})
                  </span>
                </div>
                <div
                  className={`grid grid-cols-1 ${
                    unseenNoorNotifications.length > 1 ? 'sm:grid-cols-2' : ''
                  } gap-2.5`}
                >
                  {unseenNoorNotifications.map((notif) => {
                    const isNotifDayOpen = isAcademyDayAccessAllowed(
                      notif.day,
                      gateProps
                    );
                    const isYoungDay1 = isYoungLearnersNoorDay1(
                      student.classroomId,
                      notif.day
                    );
                    const youngExtendedTitle = isYoungLearnersNoorExtendedDay(
                      student.classroomId,
                      notif.day
                    )
                      ? getYoungLearnersNoorExtendedTitleAr(
                          student.classroomId,
                          notif.day
                        )
                      : null;
                    const headingText = isYoungDay1
                      ? getYoungLearnersNoorDay1Config(student.classroomId).titleAr
                      : youngExtendedTitle
                      ? `اليوم ${toArabicDigits(notif.day)} — ${youngExtendedTitle}`
                      : `اليوم ${toArabicDigits(notif.day)}`;
                    const evaluationLabel = notif.evaluation
                      ? getSpellingEvaluationLabel(notif.evaluation)
                      : notif.reviewDecision === 'return_for_review'
                      ? 'إعادة للمراجعة'
                      : notif.status === 'teacher_approved'
                      ? 'تم الاعتماد من المعلمة'
                      : getStatusLabel(notif.status);

                    return (
                      <button
                        key={notif.day}
                        type="button"
                        disabled={!isNotifDayOpen}
                        aria-disabled={!isNotifDayOpen}
                        onClick={() => {
                          if (!isNotifDayOpen) return;
                          audioService.playClick();
                          if (dayIndex !== notif.day) {
                            void onSelectDay(notif.day);
                          }
                          setActiveBuilding('reading_house');
                        }}
                        className={`w-full text-right p-3.5 rounded-2xl bg-white border border-amber-200 transition-colors space-y-1 ${
                          isNotifDayOpen
                            ? 'hover:border-amber-400 cursor-pointer'
                            : 'opacity-80 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-900">
                          <span>
                            {headingText} — {evaluationLabel}
                          </span>
                          <span
                            className={
                              isNotifDayOpen ? 'text-amber-800' : 'text-slate-500'
                            }
                          >
                            {isNotifDayOpen
                              ? 'عرض الآن'
                              : 'مغلق حاليًا — تقييمك محفوظ'}
                          </span>
                        </div>
                        {notif.teacherNote && (
                          <div className="text-xs text-slate-700 space-y-0.5">
                            <p className="line-clamp-2 font-semibold">
                              ملاحظة المعلمة ({getTeacherNoteAuthorLabel(notif, student.classroomId, 'noor')}): {notif.teacherNote}
                            </p>
                            {(notif.noteUpdatedAt || notif.reviewedAt || notif.updatedAt) && (
                              <p className="text-[11px] text-slate-500">
                                {formatArabicNoteDateTime(
                                  notif.noteUpdatedAt || notif.reviewedAt || notif.updatedAt
                                )}
                              </p>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Unseen English Kubra Review Notification Banner (Train & Fun only) */}
            {unseenEnglishKubraNotifications.length > 0 && (
              <div
                data-english-kubra-unseen-notifications="true"
                className="sm:col-span-2 p-4 sm:p-5 rounded-3xl border-2 border-indigo-300 bg-indigo-50/90 space-y-3"
              >
                <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-indigo-950">
                  <Bell className="w-5 h-5 text-indigo-700 shrink-0" />
                  <span>
                    لديك تقييم جديد من معلمة اللغة الإنجليزية (
                    {toArabicDigits(unseenEnglishKubraNotifications.length)})
                  </span>
                </div>
                <div
                  className={`grid grid-cols-1 ${
                    unseenEnglishKubraNotifications.length > 1 ? 'sm:grid-cols-2' : ''
                  } gap-2.5`}
                >
                  {unseenEnglishKubraNotifications.map((notif) => {
                    const isNotifDayOpen = isAcademyDayAccessAllowed(
                      notif.day,
                      gateProps
                    );
                    const kubraTitle =
                      getEnglishKubraDayLesson(notif.day)?.shortLabelAr ??
                      `اليوم ${toArabicDigits(notif.day)}`;
                    const evaluationLabel =
                      notif.reviewDecision === 'return_for_review'
                        ? 'إعادة للمراجعة'
                        : notif.status === 'teacher_approved'
                        ? 'تم الاعتماد من المعلمة'
                        : getStatusLabel(notif.status);

                    return (
                      <button
                        key={notif.day}
                        type="button"
                        disabled={!isNotifDayOpen}
                        aria-disabled={!isNotifDayOpen}
                        data-english-kubra-notif-day={notif.day}
                        onClick={() => {
                          if (!isNotifDayOpen) return;
                          audioService.playClick();
                          setEnglishKubraInitialDay(notif.day);
                          if (dayIndex !== notif.day) {
                            void onSelectDay(notif.day);
                          }
                          setActiveBuilding('languages_tower');
                        }}
                        className={`w-full text-right p-3.5 rounded-2xl bg-white border border-indigo-200 transition-colors space-y-1 ${
                          isNotifDayOpen
                            ? 'hover:border-indigo-400 cursor-pointer'
                            : 'opacity-80 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-900">
                          <span>
                            {kubraTitle} — {evaluationLabel}
                          </span>
                          <span
                            className={
                              isNotifDayOpen ? 'text-indigo-800' : 'text-slate-500'
                            }
                          >
                            {isNotifDayOpen
                              ? 'عرض الآن'
                              : 'مغلق حاليًا — تقييمك محفوظ'}
                          </span>
                        </div>
                        {notif.teacherNote && (
                          <div className="text-xs text-slate-700 space-y-0.5">
                            <p className="line-clamp-2 font-semibold">
                              ملاحظة المعلمة ({getTeacherNoteAuthorLabel(notif, student.classroomId, 'english')}): {notif.teacherNote}
                            </p>
                            {(notif.noteUpdatedAt || notif.reviewedAt || notif.updatedAt) && (
                              <p className="text-[11px] text-slate-500">
                                {formatArabicNoteDateTime(
                                  notif.noteUpdatedAt || notif.reviewedAt || notif.updatedAt
                                )}
                              </p>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Unseen Spelling Review Notification Banner */}
            {unseenSpellingNotifications.length > 0 && (
              <div
                data-spelling-unseen-notifications="true"
                className="sm:col-span-2 p-4 sm:p-5 rounded-3xl border-2 border-rose-300 bg-rose-50/90 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-rose-950">
                    <Bell className="w-5 h-5 text-rose-600 shrink-0" />
                    <span>
                      لديك تقييم جديد من معلمة التهجي (
                      {toArabicDigits(unseenSpellingNotifications.length)})
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {unseenSpellingNotifications.map((notif) => {
                    const isNotifDayOpen = isAcademyDayAccessAllowed(
                      notif.day,
                      gateProps
                    );
                    return (
                      <button
                        key={notif.day}
                        type="button"
                        disabled={!isNotifDayOpen}
                        aria-disabled={!isNotifDayOpen}
                        onClick={() => {
                          if (!isNotifDayOpen) return;
                          audioService.playClick();
                          if (student.classroomId === 'fun' || student.classroomId === 'honey') {
                            setActiveBuilding(null);
                          }
                          setSpellingInitialDay(notif.day);
                          setShowSpellingLesson(true);
                        }}
                        className={`text-right p-3.5 rounded-2xl bg-white border border-rose-200 transition-colors space-y-1 ${
                          isNotifDayOpen
                            ? 'hover:border-rose-400 cursor-pointer'
                            : 'opacity-80 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-slate-900">
                          <span>
                            اليوم {toArabicDigits(notif.day)} —{' '}
                            {getSpellingEvaluationLabel(notif.evaluation)}
                          </span>
                          <span className={isNotifDayOpen ? 'text-rose-700' : 'text-slate-500'}>
                            {isNotifDayOpen ? 'عرض الآن' : 'مغلق حاليًا — تقييمك محفوظ'}
                          </span>
                        </div>
                        {notif.teacherNote && (
                          <div className="text-xs text-slate-700 space-y-0.5">
                            <p className="line-clamp-2 font-semibold">
                              ملاحظة المعلمة ({getTeacherNoteAuthorLabel(notif, student.classroomId, 'spelling')}): {notif.teacherNote}
                            </p>
                            {(notif.noteUpdatedAt || notif.reviewedAt || notif.updatedAt) && (
                              <p className="text-[11px] text-slate-500">
                                {formatArabicNoteDateTime(
                                  notif.noteUpdatedAt || notif.reviewedAt || notif.updatedAt
                                )}
                              </p>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Unified Spelling Curriculum Card (All 4 Classrooms — Central academySettings/academy) */}
            {(() => {
              const effectiveSpellingDay = effectiveDayIndex;
              const spellingTask =
                effectiveSpellingDay !== null
                  ? student.days[effectiveSpellingDay]?.spelling
                  : undefined;

              return (
                <div className="sm:col-span-2 space-y-2.5">
                  <button
                    type="button"
                    disabled={!isActiveDayOpen}
                    aria-disabled={!isActiveDayOpen}
                    data-subject-button="spelling"
                    data-subject-locked={!isActiveDayOpen ? 'true' : 'false'}
                    onClick={() => {
                      if (!isActiveDayOpen) return;
                      audioService.playClick();
                      if (student.classroomId === 'fun' || student.classroomId === 'honey') {
                        setActiveBuilding(null);
                      }
                      setSpellingInitialDay(effectiveSpellingDay ?? undefined);
                      setShowSpellingLesson(true);
                    }}
                    className={`group text-right w-full min-h-[156px] p-5 sm:p-6 rounded-3xl border-2 transition-all shadow-xs flex flex-col justify-between gap-4 ${
                      !isActiveDayOpen
                        ? hasSettingsError
                          ? 'bg-rose-50/40 border-rose-300 cursor-not-allowed opacity-90'
                          : 'bg-slate-50 border-slate-200 cursor-not-allowed opacity-85'
                        : 'bg-white border-rose-200 hover:border-rose-500 hover:bg-rose-50/40 active:scale-[0.99] cursor-pointer'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4 w-full">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                            isActiveDayOpen
                              ? 'bg-rose-100 text-rose-700'
                              : 'bg-slate-200 text-slate-500'
                          }`}
                        >
                          {isActiveDayOpen ? (
                            renderSubjectIcon('spelling')
                          ) : (
                            <Lock className="w-6 h-6" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-1">
                          <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
                            التهجي
                          </h3>
                          <p className="text-xs sm:text-sm text-slate-600 font-medium">
                            {isSettingsLoading
                              ? 'جارٍ التحقق من حالة فتح الأيام الدراسية من السحابة...'
                              : hasSettingsError
                              ? 'تعذر تحميل حالة فتح الأيام الدراسية من السحابة حاليًا — تبقى الأيام مغلقة احتياطيًا'
                              : effectiveSpellingDay !== null
                              ? getSubjectTodaySummary(
                                  effectiveSpellingDay,
                                  'spelling',
                                  student.classroomId
                                )
                              : 'جميع أيام الدراسة مغلقة حاليًا بانتظار فتحها من المشرفة العامة'}
                          </p>
                          {spellingTask?.teacherNote && effectiveSpellingDay !== null && (
                            <div className="mt-1.5 px-2.5 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-950 text-xs space-y-0.5">
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] font-extrabold text-rose-800">
                                <span>
                                  ملاحظة المعلمة ({getTeacherNoteAuthorLabel(spellingTask, student.classroomId, 'spelling')}) — اليوم {toArabicDigits(effectiveSpellingDay)}
                                </span>
                                {(spellingTask.noteUpdatedAt ||
                                  spellingTask.reviewedAt ||
                                  spellingTask.updatedAt) && (
                                  <span className="text-rose-700/80 font-bold">
                                    {formatArabicNoteDateTime(
                                      spellingTask.noteUpdatedAt ||
                                        spellingTask.reviewedAt ||
                                        spellingTask.updatedAt
                                    )}
                                  </span>
                                )}
                              </div>
                              <p className="font-semibold text-slate-800">
                                {spellingTask.teacherNote}
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-slate-100 w-full flex flex-wrap items-center justify-between gap-2">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600">
                          {isSettingsLoading ? (
                            <>
                              <RefreshCw className="w-4 h-4 text-sky-600 shrink-0 animate-spin" />
                              <span>جارٍ التحقق من حالة الفتح ({theme.name})</span>
                            </>
                          ) : hasSettingsError ? (
                            <>
                              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                              <span className="text-rose-800">
                                تعذر التحقق من حالة الفتح ({theme.name})
                              </span>
                            </>
                          ) : hasAnyOpenDay ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>
                                الأيام المفتوحة: {formatOpenDaysSummary()} ({theme.name})
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                              <span>مغلق حاليًا لجميع الفصول ({theme.name})</span>
                            </>
                          )}
                        </span>
                        {spellingTask && spellingTask.status !== 'not_started' ? (
                          <div>{renderTaskStatusBadge(spellingTask.status)}</div>
                        ) : (
                          <div className="text-xs text-slate-500">
                            منهج التهجي الموحد للأيام العشرة — يُفتح من المشرفة العامة ضمن جدول الأكاديمية الموحد
                          </div>
                        )}
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 text-sm font-extrabold whitespace-nowrap ${
                          isActiveDayOpen ? 'text-rose-700' : 'text-slate-500'
                        }`}
                      >
                        {isActiveDayOpen ? (
                          <>
                            <span>افتح الدرس والتسجيل الصوتي</span>
                            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
                          </>
                        ) : (
                          <>
                            <Lock className="w-4 h-4 shrink-0" />
                            <span>
                              {isSettingsLoading
                                ? 'جارٍ التحقق...'
                                : hasSettingsError
                                ? 'تعذر التحقق'
                                : 'مغلق حاليًا'}
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                  </button>
                </div>
              );
            })()}
          </div>
        </section>

        {/* 4. Homework & Voice Recordings Section */}
        <section
          aria-label="الواجبات والتسجيلات الصوتية"
          className={`bg-white rounded-3xl p-5 sm:p-6 border ${theme.sectionBorderClass} shadow-xs space-y-4`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display">
                قسم الواجبات والتسجيلات — اليوم {toArabicDigits(dayIndex)}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                متابعة حالة التسليم والتسجيلات الصوتية وملاحظات المعلمات
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenDailyBoard}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>لوحة الواجبات اليومية</span>
            </button>
          </div>

          <div className="divide-y divide-slate-100">
            {CLASSROOM_SUBJECT_BUTTONS.map((btn) => {
              const task = dayTasks?.[btn.subjectId] ?? { status: 'not_started' };
              const recordingNote = getRecordingStatusSummary(
                btn.subjectId,
                task,
                student.classroomId,
                dayIndex
              );

              return (
                <div
                  key={btn.subjectId}
                  className="py-4 first:pt-2 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-sm sm:text-base font-bold text-slate-900">
                      <span>{btn.label}</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-slate-600">
                        {getStatusLabel(task.status)}
                      </span>
                    </div>

                    {recordingNote && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-600">
                        <Mic className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                        <span>{recordingNote}</span>
                      </div>
                    )}

                    {task.teacherNote && (
                      <div className="mt-1.5 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs sm:text-sm text-emerald-950 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold text-emerald-800">
                          <span>
                            ملاحظة المعلمة ({getTeacherNoteAuthorLabel(task, student.classroomId, btn.subjectId)})
                          </span>
                          {(task.noteUpdatedAt || task.reviewedAt || task.updatedAt) && (
                            <span className="text-emerald-700/80 font-bold">
                              {formatArabicNoteDateTime(
                                task.noteUpdatedAt || task.reviewedAt || task.updatedAt
                              )}
                            </span>
                          )}
                        </div>
                        <p className="font-semibold text-slate-800">{task.teacherNote}</p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={!isActiveDayOpen}
                      aria-disabled={!isActiveDayOpen}
                      onClick={() => handleOpenBuilding(btn.buildingId)}
                      className={`min-h-[44px] px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                        isActiveDayOpen
                          ? 'border-slate-200 hover:border-slate-400 bg-slate-50 hover:bg-slate-100 text-slate-800 cursor-pointer'
                          : 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      {!isActiveDayOpen && <Lock className="w-3.5 h-3.5 shrink-0" />}
                      <span>
                        {!isActiveDayOpen
                          ? 'مغلق حاليًا'
                          : btn.subjectId === 'quran' || btn.subjectId === 'noor'
                          ? 'فتح الواجب والتسجيل'
                          : 'فتح التمرين'}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. Achievements, Badges & Certificate Section */}
        <section
          aria-label="الإنجازات والأوسمة والشهادة"
          className={`bg-white rounded-3xl p-5 sm:p-6 border ${theme.sectionBorderClass} shadow-xs space-y-6`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display flex items-center gap-2">
                <Award className="w-5 h-5 text-amber-500 shrink-0" />
                <span>الإنجازات والأوسمة والشهادة</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                حصيلة نجومك وأوسمتك في {theme.name}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenBuilding('heroes_arena')}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold cursor-pointer whitespace-nowrap"
              >
                عرض نافذة الأبطال والشهادة
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-center">
              <div className="text-3xl font-extrabold text-amber-700 tabular-nums">
                {toArabicDigits(student.stars)}
              </div>
              <div className="text-sm font-bold text-slate-700 mt-1">
                مجموع النجوم
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
              <div className="text-3xl font-extrabold text-emerald-700 tabular-nums">
                {toArabicDigits(totalApprovedCount)}
              </div>
              <div className="text-sm font-bold text-slate-700 mt-1">
                واجبات معتمدة
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 text-center">
              <div className="text-3xl font-extrabold text-sky-700 tabular-nums">
                {toArabicDigits(student.badges.length)}
              </div>
              <div className="text-sm font-bold text-slate-700 mt-1">
                الأوسمة المفتوحة
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 mb-2.5">
              الأوسمة المكتسبة
            </h3>
            {student.badges.length === 0 ? (
              <p className="text-sm text-slate-500">
                أكمل واجباتك اليومية في المواد الأربع لتحصل على أول وسام!
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {student.badges.map((badge) => (
                  <div
                    key={badge}
                    className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50/50 font-bold text-sm text-slate-800 flex items-center gap-2.5"
                  >
                    <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                    <span>{badge}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Student Certificate Card */}
          <div
            className={`p-6 rounded-3xl border-2 text-center space-y-2 ${theme.certificateFrameClass}`}
          >
            <div className="text-xs font-bold text-amber-800">
              شهادة تقدير — أكاديمية الأسطورة العالمية
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display">
              البطل المتميز: {student.name}
            </div>
            <p className="text-sm font-medium text-slate-700">
              {theme.name} ({theme.grade})
            </p>
            <p className="text-xs text-slate-500 pt-1">
              المشرفة العامة: أ. رقية أحمد · {ACADEMY_TAGLINE}
            </p>
          </div>
        </section>
      </main>

      {/* Existing Daily Homework Modal — connected with no cross-classroom options */}
      {showDailyBoard && (
        <DailyTasksModal
          student={effectiveStudent}
          academySettings={academySettings}
          academySettingsLoaded={academySettingsLoaded}
          academySettingsError={academySettingsError}
          onRetryAcademySettings={onRetryAcademySettings}
          isSupervisorPreview={isSupervisorPreview}
          onSelectDay={onSelectDay}
          onTeleportToBuilding={(bId) => {
            if (bId !== 'castle' && isActiveDayOpen) {
              setActiveBuilding(bId);
            }
          }}
          onOpenSpelling={() => {
            if (!isActiveDayOpen) return;
            audioService.playClick();
            setActiveBuilding(null);
            setSpellingInitialDay(effectiveDayIndex ?? undefined);
            setShowSpellingLesson(true);
          }}
          onClose={() => setShowDailyBoard(false)}
        />
      )}

      {/* Dedicated Honey KG1 Interactive English Lesson View */}
      {activeBuilding === 'languages_tower' && student.classroomId === 'honey' && (
        <HoneyEnglishLessonView
          student={effectiveStudent}
          academySettings={academySettings}
          academySettingsLoaded={academySettingsLoaded}
          academySettingsError={academySettingsError}
          onRetryAcademySettings={onRetryAcademySettings}
          isSupervisorPreview={isSupervisorPreview}
          onSelectDay={onSelectDay}
          onSubmitAutoTask={onSubmitAutoTask}
          onClose={() => setActiveBuilding(null)}
        />
      )}

      {/* Dedicated Ocean KG2 Interactive English Lesson View */}
      {activeBuilding === 'languages_tower' && student.classroomId === 'ocean' && (
        <OceanEnglishLessonView
          student={effectiveStudent}
          academySettings={academySettings}
          academySettingsLoaded={academySettingsLoaded}
          academySettingsError={academySettingsError}
          onRetryAcademySettings={onRetryAcademySettings}
          isSupervisorPreview={isSupervisorPreview}
          onSelectDay={onSelectDay}
          onSubmitAutoTask={onSubmitAutoTask}
          onClose={() => setActiveBuilding(null)}
        />
      )}

      {/* Dedicated Young Learners Math View ('عالم الأرقام') for Honey KG1 & Ocean KG2 only */}
      {activeBuilding === 'numbers_city' &&
        (student.classroomId === 'honey' || student.classroomId === 'ocean') && (
          <YoungLearnersMathLessonView
            student={effectiveStudent}
            dayIndex={effectiveDayIndex ?? dayIndex}
            academySettings={academySettings}
            academySettingsLoaded={academySettingsLoaded}
            academySettingsError={academySettingsError}
            onRetryAcademySettings={onRetryAcademySettings}
            isSupervisorPreview={isSupervisorPreview}
            onSelectDay={onSelectDay}
            onSubmitAutoTask={onSubmitAutoTask}
            onClose={() => setActiveBuilding(null)}
          />
        )}

      {/* Dedicated KG3 Math View ('مملكة الأرقام' / 'رحلة قطار الأرقام') for Fun KG3 & Train KG3 */}
      {activeBuilding === 'numbers_city' &&
        (student.classroomId === 'fun' || student.classroomId === 'train') && (
          <KG3MathLessonView
            student={effectiveStudent}
            classroomId={student.classroomId}
            dayIndex={effectiveDayIndex ?? dayIndex}
            academySettings={academySettings}
            academySettingsLoaded={academySettingsLoaded}
            academySettingsError={academySettingsError}
            onRetryAcademySettings={onRetryAcademySettings}
            isSupervisorPreview={isSupervisorPreview}
            onSelectDay={onSelectDay}
            onSubmitAutoTask={onSubmitAutoTask}
            onClose={() => setActiveBuilding(null)}
          />
        )}

      {showSpellingLesson && (
        <SpellingLessonView
          student={effectiveStudent}
          initialDay={spellingInitialDay}
          academySettings={academySettings}
          academySettingsLoaded={academySettingsLoaded}
          academySettingsError={academySettingsError}
          onRetryAcademySettings={onRetryAcademySettings}
          isSupervisorPreview={isSupervisorPreview}
          onSelectDay={onSelectDay}
          onUploadRecording={onUploadRecording}
          onSubmitManualTask={onSubmitManualTask}
          onMarkNotificationSeen={(day, reviewedAt) =>
            setSeenSpellingReviews((prev) => ({ ...prev, [day]: reviewedAt }))
          }
          onClose={() => {
            setShowSpellingLesson(false);
            setSpellingInitialDay(undefined);
          }}
        />
      )}

      {/* Dedicated Noor Al-Bayan Day 1 Interactive Lesson View for Honey KG1 & Ocean KG2 only */}
      {activeBuilding === 'reading_house' &&
        isYoungLearnersNoorDay1(student.classroomId, dayIndex) && (
          <YoungLearnersNoorDay1LessonView
            student={effectiveStudent}
            academySettings={academySettings}
            academySettingsLoaded={academySettingsLoaded}
            academySettingsError={academySettingsError}
            onRetryAcademySettings={onRetryAcademySettings}
            isSupervisorPreview={isSupervisorPreview}
            onUploadRecording={onUploadRecording}
            onSubmitManualTask={onSubmitManualTask}
            onMarkNotificationSeen={(reviewedAt) => {
              markNoorReviewSeen(student.id, 1, reviewedAt);
              setSeenNoorReviews((prev) => ({ ...prev, 1: reviewedAt }));
            }}
            onClose={() => setActiveBuilding(null)}
          />
        )}

      {/* Dedicated Noor Al-Bayan Extended Interactive Lesson View for Honey KG1 (Days 2..10) & Ocean KG2 (Days 2..5) */}
      {activeBuilding === 'reading_house' &&
        isYoungLearnersNoorExtendedDay(student.classroomId, dayIndex) && (
          <YoungLearnersNoorLessonView
            student={effectiveStudent}
            dayIndex={dayIndex}
            academySettings={academySettings}
            academySettingsLoaded={academySettingsLoaded}
            academySettingsError={academySettingsError}
            onRetryAcademySettings={onRetryAcademySettings}
            isSupervisorPreview={isSupervisorPreview}
            onSelectDay={onSelectDay}
            onUploadRecording={onUploadRecording}
            onSubmitManualTask={onSubmitManualTask}
            onMarkNotificationSeen={(reviewedDay, reviewedAt) => {
              setSeenNoorReviews((prev) => ({
                ...prev,
                [reviewedDay]: reviewedAt,
              }));
            }}
            onClose={() => setActiveBuilding(null)}
          />
        )}

      {/* Dedicated Noor Al-Bayan Kubra Interactive Lesson View for Train & Fun (Days 1..5 ONLY) */}
      {activeBuilding === 'reading_house' &&
        isNoorKubraDay(student.classroomId, dayIndex) && (
          <NoorKubraLessonView
            student={effectiveStudent}
            initialDay={dayIndex}
            academySettings={academySettings}
            academySettingsLoaded={academySettingsLoaded}
            academySettingsError={academySettingsError}
            onRetryAcademySettings={onRetryAcademySettings}
            isSupervisorPreview={isSupervisorPreview}
            onSelectDay={onSelectDay}
            onUploadRecording={onUploadRecording}
            onSubmitManualTask={onSubmitManualTask}
            onMarkNotificationSeen={(day, reviewedAt) => {
              markNoorReviewSeen(student.id, day, reviewedAt);
              setSeenNoorReviews((prev) => ({ ...prev, [day]: reviewedAt }));
            }}
            onClose={() => setActiveBuilding(null)}
          />
        )}

      {/* Dedicated English Kubra Interactive Lesson View for Train & Fun (Days 1..10 ONLY) */}
      {activeBuilding === 'languages_tower' &&
        isEnglishKubraDay(student.classroomId, dayIndex) && (
          <EnglishKubraLessonView
            student={effectiveStudent}
            initialDay={englishKubraInitialDay ?? dayIndex}
            academySettings={academySettings}
            academySettingsLoaded={academySettingsLoaded}
            academySettingsError={academySettingsError}
            onRetryAcademySettings={onRetryAcademySettings}
            isSupervisorPreview={isSupervisorPreview}
            onSelectDay={onSelectDay}
            onUploadRecording={onUploadRecording}
            onSubmitManualTask={onSubmitManualTask}
            onMarkNotificationSeen={(day, reviewedAt) =>
              setSeenEnglishKubraReviews((prev) =>
                prev[day] === reviewedAt ? prev : { ...prev, [day]: reviewedAt }
              )
            }
            onClose={() => {
              setEnglishKubraInitialDay(undefined);
              setActiveBuilding(null);
            }}
          />
        )}

      {/* Existing Subject / Activity / Certificate Modal for all other classrooms & subjects */}
      {activeBuilding &&
        activeBuilding !== 'castle' &&
        !(
          activeBuilding === 'reading_house' &&
          isYoungLearnersNoorDay1(student.classroomId, dayIndex)
        ) &&
        !(
          activeBuilding === 'reading_house' &&
          isYoungLearnersNoorExtendedDay(student.classroomId, dayIndex)
        ) &&
        !(
          activeBuilding === 'reading_house' &&
          isNoorKubraDay(student.classroomId, dayIndex)
        ) &&
        !(
          activeBuilding === 'languages_tower' &&
          (student.classroomId === 'honey' || student.classroomId === 'ocean')
        ) &&
        !(
          activeBuilding === 'languages_tower' &&
          isEnglishKubraDay(student.classroomId, dayIndex)
        ) &&
        !(
          activeBuilding === 'numbers_city' &&
          (student.classroomId === 'honey' || student.classroomId === 'ocean')
        ) &&
        !(
          activeBuilding === 'numbers_city' &&
          (student.classroomId === 'fun' || student.classroomId === 'train')
        ) && (

          <BuildingActivityModal
            buildingId={activeBuilding}
            student={effectiveStudent}
            academySettings={academySettings}
            academySettingsLoaded={academySettingsLoaded}
            academySettingsError={academySettingsError}
            onRetryAcademySettings={onRetryAcademySettings}
            isSupervisorPreview={isSupervisorPreview}
            onUpdateAvatar={onUpdateAvatar}
            onSubmitAutoTask={onSubmitAutoTask}
            onSubmitManualTask={onSubmitManualTask}
            onUploadRecording={onUploadRecording}
            onTeleportToDistrict={() => undefined}
            onTeleportToBuilding={(bId) => {
              if (bId !== 'castle' && isActiveDayOpen) {
                setActiveBuilding(bId);
              }
            }}
            onSelectDay={onSelectDay}
            onMarkNoorNotificationSeen={(day, reviewedAt) => {
              setSeenNoorReviews((prev) => ({ ...prev, [day]: reviewedAt }));
            }}
            onClose={() => setActiveBuilding(null)}
          />
        )}
    </div>
  );
};
