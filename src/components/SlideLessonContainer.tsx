import React from 'react';
import { ChevronRight, ChevronLeft, X, Sparkles, CheckCircle2 } from 'lucide-react';

export interface SlideLessonContainerProps {
  titleAr: string;
  subtitleAr: string;
  currentSlideIndex: number;
  totalSlides: number;
  onPrev: () => void;
  onNext: () => void;
  canPrev: boolean;
  canNext: boolean;
  isLastSlide: boolean;
  primaryColor: string;
  accentColor: string;
  classroomNameAr: string;
  onClose: () => void;
  children: React.ReactNode;
}

export const SlideLessonContainer: React.FC<SlideLessonContainerProps> = ({
  titleAr,
  subtitleAr,
  currentSlideIndex,
  totalSlides,
  onPrev,
  onNext,
  canPrev,
  canNext,
  isLastSlide,
  primaryColor,
  accentColor,
  classroomNameAr,
  onClose,
  children,
}) => {
  const progressPercent = Math.round(((currentSlideIndex + 1) / totalSlides) * 100);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-md p-2 sm:p-4 md:p-6 overflow-hidden">
      {/* Main Container Card */}
      <div className="flex flex-col flex-1 max-w-5xl w-full mx-auto bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        
        {/* Header Bar */}
        <div
          className="px-6 py-4 flex items-center justify-between text-white shadow-md relative"
          style={{ background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})` }}
        >
          <div className="flex items-center gap-3">
            <span className="px-3 py-1 bg-white/20 backdrop-blur-sm rounded-full text-xs font-bold tracking-wide">
              {classroomNameAr}
            </span>
            <div>
              <h2 className="text-lg sm:text-xl font-black">{titleAr}</h2>
              <p className="text-xs sm:text-sm text-white/95 font-medium">{subtitleAr}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors cursor-pointer"
            title="إغلاق"
            aria-label="إغلاق الدرس"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Progress Bar & Slide Indicator */}
        <div className="bg-slate-50 px-6 py-3 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-500 animate-pulse" />
            <span className="text-sm font-bold text-slate-700">
              الشريحة {currentSlideIndex + 1} من {totalSlides}
            </span>
          </div>

          <div className="w-full sm:w-64 bg-slate-200 h-3 rounded-full overflow-hidden shadow-inner">
            <div
              className="h-full transition-all duration-300 rounded-full"
              style={{
                width: `${progressPercent}%`,
                background: `linear-gradient(90deg, ${primaryColor}, ${accentColor})`,
              }}
            />
          </div>

          <span className="text-xs font-bold text-slate-500">
            {progressPercent}% مكتمل
          </span>
        </div>

        {/* Content Viewport */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8 flex flex-col items-center justify-center bg-gradient-to-b from-slate-50/50 to-white">
          <div className="w-full max-w-3xl mx-auto flex flex-col items-center justify-center">
            {children}
          </div>
        </div>

        {/* Bottom Navigation Footer */}
        <div className="px-6 py-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
          <button
            onClick={onPrev}
            disabled={!canPrev}
            className={`px-5 py-2.5 rounded-2xl font-bold flex items-center gap-2 transition-all ${
              canPrev
                ? 'bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 shadow-sm cursor-pointer'
                : 'bg-slate-200 text-slate-400 cursor-not-allowed opacity-60'
            }`}
          >
            <ChevronRight className="w-5 h-5" />
            <span>السابق</span>
          </button>

          <div className="text-xs font-semibold text-slate-500 hidden sm:block">
            استخدم أزرار التنقل أو اللمس للتنقل بين الشرائح
          </div>

          <button
            onClick={onNext}
            disabled={!canNext}
            className={`px-6 py-2.5 rounded-2xl font-bold flex items-center gap-2 transition-all shadow-md ${
              canNext
                ? 'text-white cursor-pointer hover:opacity-95 scale-105'
                : 'bg-slate-300 text-slate-500 cursor-not-allowed opacity-60'
            }`}
            style={
              canNext
                ? { background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})` }
                : {}
            }
          >
            <span>{isLastSlide ? 'إنهاء الدرس' : 'التالي'}</span>
            <ChevronLeft className="w-5 h-5" />
          </button>
        </div>

      </div>
    </div>
  );
};
