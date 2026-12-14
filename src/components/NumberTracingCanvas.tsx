import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import {
  evaluateNumberTracing,
  getNumberTraceTemplate,
  NumberTracePoint,
  NumberTracingEvaluation,
} from '../utils/numberTracing';

export type MathClassroomThemeId = 'honey' | 'ocean';

interface NumberTracingCanvasProps {
  targetNumber: number;
  targetArabic?: string;
  labelAr: string;
  completed?: boolean;
  classroomTheme?: 'honey' | 'ocean' | 'fun' | 'train';
  onPassed: (num: number) => void;
}

const CANVAS_THEMES: Record<
  MathClassroomThemeId,
  {
    bgFill: string;
    guideLine: string;
    guideStroke: string;
    badgeFill: string;
    badgeText: string;
    userInk: string;
    cardBorder: string;
    cardBg: string;
    titleText: string;
    verifyBtn: string;
    clearBtn: string;
    passBadge: string;
  }
> = {
  honey: {
    bgFill: '#FFFDF7',
    guideLine: 'rgba(180, 83, 9, 0.14)',
    guideStroke: 'rgba(180, 83, 9, 0.42)',
    badgeFill: '#78350F',
    badgeText: '#FFFBEB',
    userInk: '#B45309',
    cardBorder: 'border-amber-200',
    cardBg: 'bg-white',
    titleText: 'text-[#4E2609]',
    verifyBtn: 'bg-[#78350F] hover:bg-[#5C2D0C] text-amber-50',
    clearBtn: 'border-amber-300 bg-white hover:bg-amber-50 text-[#4E2609]',
    passBadge: 'text-emerald-700',
  },
  ocean: {
    bgFill: '#F0FDFA',
    guideLine: 'rgba(3, 105, 161, 0.14)',
    guideStroke: 'rgba(3, 105, 161, 0.42)',
    badgeFill: '#0C4A6E',
    badgeText: '#F0F9FF',
    userInk: '#0369A1',
    cardBorder: 'border-cyan-200',
    cardBg: 'bg-white',
    titleText: 'text-[#0C4A6E]',
    verifyBtn: 'bg-[#0C4A6E] hover:bg-[#075985] text-sky-50',
    clearBtn: 'border-cyan-300 bg-white hover:bg-cyan-50 text-[#0C4A6E]',
    passBadge: 'text-emerald-700',
  },
};

export const NumberTracingCanvas: React.FC<NumberTracingCanvasProps> = ({
  targetNumber,
  targetArabic,
  labelAr,
  completed = false,
  classroomTheme = 'honey',
  onPassed,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<NumberTracePoint[][]>([]);
  const isDrawingRef = useRef(false);

  const [hasInk, setHasInk] = useState(false);
  const [evaluation, setEvaluation] = useState<NumberTracingEvaluation | null>(
    null
  );

  const resolvedTheme: MathClassroomThemeId =
    classroomTheme === 'fun'
      ? 'ocean'
      : classroomTheme === 'train'
      ? 'honey'
      : (classroomTheme ?? 'honey');
  const palette = CANVAS_THEMES[resolvedTheme];
  const template = getNumberTraceTemplate(targetNumber);
  const resolvedArabic = targetArabic ?? template?.arabicNumeral ?? '';

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const width = canvas.width / dpr;
    const height = canvas.height / dpr;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 1. Background + baseline guides
    ctx.fillStyle = palette.bgFill;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = palette.guideLine;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    [0.14, 0.5, 0.86].forEach((ratio) => {
      const y = height * ratio;
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(width - 16, y);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // 2. Dotted template path + starting stroke numbers
    if (template) {
      ctx.strokeStyle = palette.guideStroke;
      ctx.lineWidth = Math.max(8, width * 0.042);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([4, 14]);

      template.strokes.forEach((stroke) => {
        if (stroke.length === 0) return;
        ctx.beginPath();
        stroke.forEach((pt, idx) => {
          const px = (pt.x / 100) * width;
          const py = (pt.y / 100) * height;
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      });
      ctx.setLineDash([]);

      template.strokes.forEach((stroke, sIdx) => {
        if (stroke.length === 0) return;
        const start = stroke[0];
        const sx = (start.x / 100) * width;
        const sy = (start.y / 100) * height;

        ctx.fillStyle = palette.badgeFill;
        ctx.beginPath();
        ctx.arc(sx, sy, 11, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = palette.badgeText;
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(sIdx + 1), sx, sy + 0.5);
      });
    }

    // 3. Child's strokes
    ctx.strokeStyle = completed ? '#059669' : palette.userInk;
    ctx.lineWidth = Math.max(10, width * 0.05);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of strokesRef.current) {
      if (stroke.length === 0) continue;
      ctx.beginPath();
      stroke.forEach((pt, idx) => {
        const px = (pt.x / 100) * width;
        const py = (pt.y / 100) * height;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    ctx.restore();
  }, [completed, palette, template]);

  useEffect(() => {
    strokesRef.current = [];
    isDrawingRef.current = false;
    setHasInk(false);
    setEvaluation(null);
  }, [targetNumber]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const size = Math.max(220, Math.min(340, rect.width || 280));
      const dpr = window.devicePixelRatio || 1;
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      redraw();
    };

    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, [redraw]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  // Block mobile touch scrolling during canvas tracing
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const preventScroll = (e: TouchEvent) => {
      e.preventDefault();
    };
    canvas.addEventListener('touchstart', preventScroll, { passive: false });
    canvas.addEventListener('touchmove', preventScroll, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', preventScroll);
      canvas.removeEventListener('touchmove', preventScroll);
    };
  }, []);

  const toNormalizedPoint = (
    clientX: number,
    clientY: number
  ): NumberTracePoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const x = Math.max(
      0,
      Math.min(100, ((clientX - rect.left) / rect.width) * 100)
    );
    const y = Math.max(
      0,
      Math.min(100, ((clientY - rect.top) / rect.height) * 100)
    );
    return { x, y };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    isDrawingRef.current = true;
    strokesRef.current.push([pt]);
    setHasInk(true);
    setEvaluation(null);
    redraw();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    const current = strokesRef.current[strokesRef.current.length - 1];
    if (current) {
      current.push(pt);
      redraw();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    isDrawingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture was already released
    }
  };

  const handleClear = () => {
    strokesRef.current = [];
    isDrawingRef.current = false;
    setHasInk(false);
    setEvaluation(null);
    redraw();
  };

  const handleVerify = () => {
    const result = evaluateNumberTracing(targetNumber, strokesRef.current);
    setEvaluation(result);
    if (result.passed) {
      onPassed(targetNumber);
    }
  };

  return (
    <div
      className="flex flex-col items-center gap-3 w-full"
      data-testid={`number-tracing-box-${targetNumber}`}
    >
      <div className="flex items-center justify-between w-full max-w-[340px]">
        <span className={`text-base sm:text-lg font-extrabold ${palette.titleText}`}>
          {labelAr}
        </span>
        <span className="text-sm font-bold text-slate-600 tabular-nums">
          {targetNumber} / {resolvedArabic}
        </span>
      </div>

      {completed && (
        <span
          className={`inline-flex items-center gap-1 text-sm font-bold ${palette.passBadge}`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>تم التتبع بنجاح</span>
        </span>
      )}

      <div
        className={`relative w-full max-w-[340px] aspect-square rounded-3xl border-2 ${palette.cardBorder} ${palette.cardBg} shadow-sm overflow-hidden`}
      >
        <canvas
          ref={canvasRef}
          data-testid={`number-tracing-canvas-${targetNumber}`}
          aria-label={`لوحة تتبع وكتابة الرقم ${targetNumber}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-full block touch-none select-none cursor-crosshair"
        />
      </div>

      {evaluation && (
        <div
          role="status"
          data-testid={`number-tracing-feedback-${targetNumber}`}
          className={`w-full max-w-[340px] p-3 rounded-2xl border text-sm font-bold flex items-start gap-2 ${
            evaluation.passed
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-300 text-amber-900'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{evaluation.messageAr}</span>
        </div>
      )}

      <div className="flex items-center gap-3 w-full max-w-[340px]">
        <button
          type="button"
          onClick={handleClear}
          className={`min-h-[48px] px-4 py-2.5 rounded-2xl border font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${palette.clearBtn}`}
        >
          <RotateCcw className="w-4 h-4 shrink-0" />
          <span>مسح</span>
        </button>

        <button
          type="button"
          data-testid={`btn-verify-number-trace-${targetNumber}`}
          disabled={!hasInk}
          onClick={handleVerify}
          className={`flex-1 min-h-[48px] px-5 py-2.5 rounded-2xl disabled:bg-slate-300 disabled:text-slate-600 disabled:cursor-not-allowed font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer ${palette.verifyBtn}`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>تحقق من الكتابة</span>
        </button>
      </div>
    </div>
  );
};
