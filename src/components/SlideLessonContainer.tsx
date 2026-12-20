import React, { useEffect, useRef } from 'react';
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
  resetScrollKey?: string | number;
  headerSlot?: React.ReactNode;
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
  resetScrollKey,
  headerSlot,
  children,
}) => {
  const progressPercent = Math.round(((currentSlideIndex + 1) / totalSlides) * 100);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = contentScrollRef.current;
    if (el) {
      el.scrollTop = 0;
    }
  }, [currentSlideIndex, resetScrollKey]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/80 backdrop-blur-md p-2 sm:p-4 md:p-6 overflow-hidden overscroll-contain supports-[height:100dvh]:h-dvh supports-[height:100dvh]:max-h-dvh">
      {/* Main Container Card */}
      <div className="flex flex-col flex-1 min-h-0 max-w-5xl w-full mx-auto bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden">
        
        {/* Header Bar */}
        <div
          className="shrink-0 px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between gap-2 text-white shadow-md relative"
          style={{ background: `linear-gradient(135deg, ${primaryColor}, ${accentColor})` }}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <span className="shrink-0 px-2.5 sm:px-3 py-1 bg-white/20 backdrop-blur-sm rounded-full text-[11px] sm:text-xs font-bold tracking-wide">
              {classroomNameAr}
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-black leading-snug">{titleAr}</h2>
              <p className="text-xs sm:text-sm text-white/95 font-medium leading-snug">{subtitleAr}</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="shrink-0 w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors cursor-pointer"
            title="إغلاق"
            aria-label="إغلاق الدرس"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Progress Bar & Slide Indicator */}
        <div className="shrink-0 bg-slate-50 px-4 py-2.5 sm:px-6 sm:py-3 border-b border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-3">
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

        {headerSlot && (
          <div className="shrink-0 bg-white border-b border-slate-100 px-3 py-2 sm:px-6 sm:py-2.5">
            {headerSlot}
          </div>
        )}

        {/* Content Viewport: justify-start + child my-auto safely centers short slides without clipping tall content above scrollTop=0 */}
        <div
          ref={contentScrollRef}
          data-slide-scroll-viewport="true"
          className="flex-1 min-h-0 w-full overflow-y-auto overflow-x-hidden overscroll-y-contain p-3 sm:p-8 flex flex-col items-center justify-start bg-gradient-to-b from-slate-50/50 to-white"
        >
          <div className="w-full max-w-3xl mx-auto shrink-0 my-auto pb-2 flex flex-col items-center">
            {children}
          </div>
        </div>

        {/* Bottom Navigation Footer */}
        <div className="shrink-0 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between gap-2">
          <button
            onClick={onPrev}
            disabled={!canPrev}
            className={`px-4 sm:px-5 py-2.5 rounded-2xl font-bold flex items-center gap-2 transition-all ${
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
            className={`px-5 sm:px-6 py-2.5 rounded-2xl font-bold flex items-center gap-2 transition-all shadow-md ${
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
