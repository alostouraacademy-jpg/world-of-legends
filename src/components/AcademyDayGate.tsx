import React from 'react';
import { AlertCircle, Loader2, Lock, RefreshCw } from 'lucide-react';
import { toArabicDigits } from '../data/academyData';
import {
  DEFAULT_ACADEMY_ACCESS_SETTINGS,
  isAcademyDayOpen,
  type AcademyAccessSettings,
} from '../services/academySettingsService';

export interface AcademyDayGateProps {
  academySettings?: AcademyAccessSettings;
  academySettingsLoaded?: boolean;
  academySettingsError?: string | null;
  onRetryAcademySettings?: () => void;
  isSupervisorPreview?: boolean;
}

export type AcademyDayAccessMode = 'preview' | 'loading' | 'error' | 'ready';

export function getAcademyDayAccessMode(
  gate: AcademyDayGateProps
): AcademyDayAccessMode {
  if (gate.isSupervisorPreview) {
    return 'preview';
  }
  if (gate.academySettingsError) {
    return 'error';
  }
  if (gate.academySettingsLoaded === false) {
    return 'loading';
  }
  return 'ready';
}

/**
 * Single authoritative client-side gate checking ONLY academySettings/academy.openedDays.
 * Fails closed on loading, error, or missing settings. Never consults student.currentDay
 * or legacy spellingSettings.maxOpenDay.
 */
export function isAcademyDayAccessAllowed(
  day: number | null | undefined,
  gate: AcademyDayGateProps
): boolean {
  if (gate.isSupervisorPreview) {
    return typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 10;
  }
  if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 10) {
    return false;
  }
  if (gate.academySettingsError || gate.academySettingsLoaded === false) {
    return false;
  }
  return isAcademyDayOpen(day, gate.academySettings ?? DEFAULT_ACADEMY_ACCESS_SETTINGS);
}

export function getOpenAcademyDays(gate: AcademyDayGateProps): number[] {
  if (gate.isSupervisorPreview) {
    return [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  }
  if (gate.academySettingsError || gate.academySettingsLoaded === false) {
    return [];
  }
  const raw = gate.academySettings?.openedDays;
  if (!Array.isArray(raw)) {
    return [];
  }
  const valid = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && item <= 10) {
      valid.add(item);
    }
  }
  return Array.from(valid).sort((a, b) => a - b);
}

interface AcademyDayGateNoticeProps {
  mode: AcademyDayAccessMode;
  day?: number | null;
  subjectLabelAr?: string;
  errorMessage?: string | null;
  onRetry?: () => void;
  onClose?: () => void;
}

export const AcademyDayGateNotice: React.FC<AcademyDayGateNoticeProps> = ({
  mode,
  day,
  subjectLabelAr,
  errorMessage,
  onRetry,
  onClose,
}) => {
  if (mode === 'loading') {
    return (
      <div
        role="status"
        data-academy-gate-state="loading"
        className="w-full max-w-xl mx-auto p-8 rounded-3xl border-2 border-sky-200 bg-sky-50 text-center space-y-4"
      >
        <div className="w-16 h-16 mx-auto rounded-2xl bg-sky-600 text-white flex items-center justify-center shadow-md">
          <Loader2 className="w-8 h-8 animate-spin" />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg sm:text-xl font-extrabold text-sky-950 font-display">
            جارٍ التحقق من حالة فتح الأيام الدراسية...
          </h3>
          <p className="text-xs sm:text-sm text-sky-800 font-semibold leading-relaxed max-w-md mx-auto">
            تبقى الدروس مغلقة احتياطيًا حتى وصول حالة الأيام المعتمدة من الأكاديمية.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2.5 rounded-xl text-sm font-bold bg-white border border-sky-200 text-sky-900 shadow-sm cursor-pointer hover:bg-sky-100"
          >
            العودة إلى صفحة الفصل
          </button>
        )}
      </div>
    );
  }

  if (mode === 'error') {
    return (
      <div
        role="alert"
        data-academy-gate-state="error"
        data-spelling-settings-error="true"
        className="w-full max-w-xl mx-auto p-8 rounded-3xl border-2 border-rose-300 bg-rose-50 text-center space-y-4"
      >
        <div className="w-16 h-16 mx-auto rounded-2xl bg-rose-600 text-white flex items-center justify-center shadow-md">
          <AlertCircle className="w-8 h-8" />
        </div>
        <div className="space-y-2">
          <h3 className="text-lg sm:text-xl font-extrabold text-rose-950 font-display">
            تعذر تحميل حالة فتح الأيام الدراسية
          </h3>
          <p className="text-xs sm:text-sm text-rose-800 font-semibold leading-relaxed max-w-md mx-auto">
            {errorMessage ||
              'تعذر قراءة حالة الأيام المعتمدة من السحابة. تبقى الدروس مغلقة احتياطيًا حتى إعادة المحاولة.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {onRetry && (
            <button
              type="button"
              data-academy-settings-retry="true"
              data-spelling-settings-retry="true"
              onClick={onRetry}
              className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold shadow-sm inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>إعادة المحاولة</span>
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-2.5 rounded-xl text-sm font-bold bg-white border border-rose-200 text-rose-900 shadow-sm cursor-pointer hover:bg-rose-100"
            >
              العودة إلى صفحة الفصل
            </button>
          )}
        </div>
      </div>
    );
  }

  const dayText =
    typeof day === 'number' && Number.isInteger(day) && day >= 1 && day <= 10
      ? `اليوم ${toArabicDigits(day)}`
      : 'هذا الدرس';

  return (
    <div
      data-academy-gate-state="locked"
      data-spelling-locked-state="true"
      className="w-full max-w-xl mx-auto p-8 rounded-3xl border-2 border-slate-200 bg-slate-50 text-center space-y-4"
    >
      <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-700 text-white flex items-center justify-center shadow-md">
        <Lock className="w-8 h-8" />
      </div>
      <div className="space-y-2">
        <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display">
          {dayText} مغلق حاليًا{subjectLabelAr ? ` — ${subjectLabelAr}` : ''}
        </h3>
        <p className="text-xs sm:text-sm text-slate-700 leading-relaxed max-w-md mx-auto">
          لم تعتمد المشرفة العامة فتح {dayText} بعد أو أُغلق مؤقتًا. تبقى جميع تسجيلاتك وإجاباتك ونجومك محفوظة كما هي.
        </p>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-slate-900 shadow-sm cursor-pointer hover:bg-slate-800"
        >
          العودة إلى صفحة الفصل
        </button>
      )}
    </div>
  );
};
