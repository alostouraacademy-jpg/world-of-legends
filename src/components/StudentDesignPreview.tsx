import React, { useState } from 'react';
import { Eye, X } from 'lucide-react';
import type {
  AutoTaskSubmitResponse,
  ManualTaskSubmitRequest,
  ManualTaskSubmitResponse,
  RecordingUploadResponse,
} from '../services/apiClient';
import { createEmptyDaysMap } from '../services/authSessionService';
import type { PendingLocalRecording, RecordingSubjectId } from '../services/recordingService';
import type {
  EnglishAutoAnswerPayload,
  MathAutoAnswerPayload,
  StudentRecord,
} from '../types/academy';
import { ClassroomHomeView } from './ClassroomHomeView';

export const DESIGN_PREVIEW_QUERY_PARAM = 'preview';
export const DESIGN_PREVIEW_QUERY_VALUE = 'student';

/**
 * Allows Design Preview ONLY in local dev or Google AI Studio Preview (*.run.app).
 * Automatically disabled on Netlify Production domains.
 */
export function isStudentDesignPreviewAllowed(
  overrideHostname?: string,
  overrideIsDev?: boolean
): boolean {
  const isDev =
    typeof overrideIsDev === 'boolean'
      ? overrideIsDev
      : Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV);

  if (isDev && overrideHostname === undefined) {
    return true;
  }

  const host = (
    overrideHostname ??
    (typeof window !== 'undefined' && window.location
      ? window.location.hostname
      : '')
  )
    .trim()
    .toLowerCase();

  if (!host) {
    return isDev;
  }

  return (
    isDev ||
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '[::1]' ||
    host.endsWith('.run.app')
  );
}

export function hasStudentDesignPreviewQueryFlag(search?: string): boolean {
  const rawSearch =
    typeof search === 'string'
      ? search
      : typeof window !== 'undefined' && window.location
      ? window.location.search
      : '';

  if (!rawSearch) return false;
  try {
    return (
      new URLSearchParams(rawSearch).get(DESIGN_PREVIEW_QUERY_PARAM) ===
      DESIGN_PREVIEW_QUERY_VALUE
    );
  } catch {
    return false;
  }
}

export function createPreviewStudentRecord(): StudentRecord {
  const days = createEmptyDaysMap();
  days[1] = {
    english: { status: 'auto_approved', score: 100 },
    noor: {
      status: 'pending_review',
      teacherNote: 'ملاحظة تجريبية: قراءة جميلة وموفقة يا أحمد',
    },
    quran: { status: 'not_started' },
    math: { status: 'not_started' },
    spelling: { status: 'not_started' },
  };

  return {
    id: 'preview_0000',
    name: 'أحمد التجريبي',
    classroomId: 'honey',
    avatar: {
      gender: 'boy',
      outfitColor: '#2563EB',
      hairColor: '#27272A',
      headwearColor: '#F59E0B',
      backpackColor: '#F97316',
    },
    stars: 12,
    badges: ['وسام البداية المشرقة'],
    currentDay: 1,
    days,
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

interface StudentDesignPreviewProps {
  onExitPreview: () => void;
}

export const StudentDesignPreview: React.FC<StudentDesignPreviewProps> = ({
  onExitPreview,
}) => {
  const [previewStudent, setPreviewStudent] = useState<StudentRecord>(() =>
    createPreviewStudentRecord()
  );

  const handlePreviewSelectDay = async (day: number): Promise<void> => {
    const safeDay = Math.max(1, Math.min(10, Math.round(day)));
    setPreviewStudent((prev) => ({
      ...prev,
      currentDay: safeDay,
    }));
  };

  const handlePreviewSubmitAutoTask = async (
    _subjectId: 'english' | 'math',
    _answer: EnglishAutoAnswerPayload | MathAutoAnswerPayload
  ): Promise<AutoTaskSubmitResponse> => {
    return {
      approved: false,
      score: 0,
      starsAwarded: 0,
      totalStars: previewStudent.stars,
      feedback:
        'معاينة تجريبية: هذا الوضع لمراجعة التصميم فقط، ولا يتم إرسال الإجابات أو إضافة نجوم حقيقية.',
    };
  };

  const handlePreviewSubmitManualTask = async (
    _subjectId: 'noor' | 'quran' | 'spelling' | 'english',
    _submission: ManualTaskSubmitRequest['submission'],
    _dayOverride?: number
  ): Promise<ManualTaskSubmitResponse> => {
    throw new Error(
      'معاينة تجريبية: إرسال الواجبات للمعلمات معطل في وضع المعاينة التصميمية.'
    );
  };

  const handlePreviewUploadRecording = async (
    _subjectId: RecordingSubjectId,
    _pending: PendingLocalRecording
  ): Promise<RecordingUploadResponse> => {
    throw new Error(
      'معاينة تجريبية: رفع التسجيلات الصوتية معطل في وضع المعاينة التصميمية.'
    );
  };

  return (
    <div className="min-h-screen flex flex-col" data-design-preview="true">
      {/* Unmistakable Design Preview Indicator Banner */}
      <div
        role="region"
        aria-label="شريط المعاينة التجريبية"
        className="bg-amber-300 text-amber-950 border-b-2 border-amber-500 px-4 py-2.5 shadow-xs z-40"
      >
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold">
            <Eye className="w-4 h-4 shrink-0" />
            <span>معاينة تجريبية</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold">
              تصميم واجهة الطالب ببيانات وهمية (دون تسجيل دخول أو حفظ سحابي)
            </span>
          </div>

          <button
            type="button"
            onClick={onExitPreview}
            className="min-h-[36px] px-3 py-1 rounded-xl bg-amber-950 hover:bg-amber-900 text-amber-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <X className="w-3.5 h-3.5 shrink-0" />
            <span>إغلاق المعاينة</span>
          </button>
        </div>
      </div>

      <ClassroomHomeView
        student={previewStudent}
        onUpdateAvatar={() => undefined}
        onSelectDay={handlePreviewSelectDay}
        onSubmitAutoTask={handlePreviewSubmitAutoTask}
        onSubmitManualTask={handlePreviewSubmitManualTask}
        onUploadRecording={handlePreviewUploadRecording}
        onLogout={onExitPreview}
      />
    </div>
  );
};
