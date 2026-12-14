import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eraser, PenTool, RotateCcw } from 'lucide-react';
import {
  evaluateLetterTracing,
  getLetterTraceTemplate,
  type LetterTracingEvaluation,
  type TracePoint,
} from '../utils/letterTracing';

interface LetterTracingCanvasProps {
  targetChar: string;
  labelAr: string;
  completed?: boolean;
  onPassed: (char: string) => void;
}

const LOGICAL_SIZE = 320;

export const LetterTracingCanvas: React.FC<LetterTracingCanvasProps> = ({
  targetChar,
  labelAr,
  completed = false,
  onPassed,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<TracePoint[][]>([]);
  const activeStrokeRef = useRef<TracePoint[] | null>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const [hasInk, setHasInk] = useState(false);
  const [evaluation, setEvaluation] = useState<LetterTracingEvaluation | null>(null);

  const template = getLetterTraceTemplate(targetChar);

  const redrawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const targetPx = LOGICAL_SIZE * dpr;
    if (canvas.width !== targetPx || canvas.height !== targetPx) {
      canvas.width = targetPx;
      canvas.height = targetPx;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, LOGICAL_SIZE, LOGICAL_SIZE);

    // Subtle primary writing guidelines (warm honey notebook lines)
    ctx.strokeStyle = 'rgba(180, 83, 9, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    [0.14, 0.5, 0.86].forEach((ratio) => {
      const y = ratio * LOGICAL_SIZE;
      ctx.beginPath();
      ctx.moveTo(16, y);
      ctx.lineTo(LOGICAL_SIZE - 16, y);
      ctx.stroke();
    });
    ctx.setLineDash([]);

    // Dotted canonical guide for targetChar
    if (template) {
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = completed ? 'rgba(16, 185, 129, 0.4)' : 'rgba(120, 53, 15, 0.34)';
      ctx.lineWidth = 11;
      ctx.setLineDash([4, 14]);

      for (const stroke of template.strokes) {
        if (stroke.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(
          (stroke[0].x / 100) * LOGICAL_SIZE,
          (stroke[0].y / 100) * LOGICAL_SIZE
        );
        for (let i = 1; i < stroke.length; i++) {
          ctx.lineTo(
            (stroke[i].x / 100) * LOGICAL_SIZE,
            (stroke[i].y / 100) * LOGICAL_SIZE
          );
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Start indicators for each stroke
      template.strokes.forEach((stroke, idx) => {
        if (stroke.length === 0) return;
        const sx = (stroke[0].x / 100) * LOGICAL_SIZE;
        const sy = (stroke[0].y / 100) * LOGICAL_SIZE;
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(sx, sy, 9, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#451A03';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), sx, sy + 0.5);
      });
    }

    // User-drawn finger/pen strokes
    const allStrokes = activeStrokeRef.current
      ? [...strokesRef.current, activeStrokeRef.current]
      : strokesRef.current;

    ctx.strokeStyle = completed ? '#059669' : '#78350F';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of allStrokes) {
      if (stroke.length === 0) continue;
      ctx.beginPath();
      ctx.moveTo(
        (stroke[0].x / 100) * LOGICAL_SIZE,
        (stroke[0].y / 100) * LOGICAL_SIZE
      );
      if (stroke.length === 1) {
        ctx.lineTo(
          (stroke[0].x / 100) * LOGICAL_SIZE + 0.1,
          (stroke[0].y / 100) * LOGICAL_SIZE + 0.1
        );
      } else {
        for (let i = 1; i < stroke.length; i++) {
          ctx.lineTo(
            (stroke[i].x / 100) * LOGICAL_SIZE,
            (stroke[i].y / 100) * LOGICAL_SIZE
          );
        }
      }
      ctx.stroke();
    }

    ctx.restore();
  };

  // Reset board whenever targetChar changes
  useEffect(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setHasInk(false);
    setEvaluation(null);
    redrawCanvas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetChar]);

  useEffect(() => {
    redrawCanvas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completed]);

  // Prevent iOS Safari scrolling / pinch-zoom during active touch tracing inside canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const blockTouchScroll = (e: TouchEvent) => {
      e.preventDefault();
    };
    canvas.addEventListener('touchstart', blockTouchScroll, { passive: false });
    canvas.addEventListener('touchmove', blockTouchScroll, { passive: false });
    return () => {
      canvas.removeEventListener('touchstart', blockTouchScroll);
      canvas.removeEventListener('touchmove', blockTouchScroll);
    };
  }, []);

  const toNormalizedPoint = (clientX: number, clientY: number): TracePoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 50, y: 50 };
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * 100;
    return {
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (completed) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (canvas && typeof canvas.setPointerCapture === 'function') {
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture error on synthetic test events
      }
    }
    activePointerIdRef.current = e.pointerId;
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    activeStrokeRef.current = [pt];
    setEvaluation(null);
    setHasInk(true);
    redrawCanvas();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (completed) return;
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    e.preventDefault();
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    const current = activeStrokeRef.current;
    const last = current[current.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 0.8) {
      current.push(pt);
      redrawCanvas();
    }
  };

  const finishStroke = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    e.preventDefault();
    if (activeStrokeRef.current.length >= 2) {
      strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
    }
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    redrawCanvas();
  };

  const handleClear = () => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setHasInk(false);
    setEvaluation(null);
    redrawCanvas();
  };

  const handleVerifyTracing = () => {
    const result = evaluateLetterTracing(targetChar, strokesRef.current);
    setEvaluation(result);
    if (result.passed) {
      onPassed(targetChar);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-base sm:text-lg font-extrabold text-[#4E2609]">
          <PenTool className="w-5 h-5 text-amber-700 shrink-0" />
          <span>{labelAr}</span>
        </div>
        <span className="text-xs sm:text-sm font-bold text-amber-900/80">
          تتبع النقاط ابتداءً من الرقم (١)
        </span>
      </div>

      <div className="flex flex-col items-center gap-4">
        <div className="w-full max-w-[340px] aspect-square rounded-3xl border-2 border-amber-300 bg-[#FFFDF7] shadow-inner overflow-hidden relative select-none">
          <canvas
            ref={canvasRef}
            data-testid={`tracing-canvas-${targetChar}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className="w-full h-full block touch-none select-none cursor-crosshair"
            aria-label={`لوحة تتبع الحرف ${targetChar}`}
          />

          {completed && (
            <div className="absolute inset-x-3 bottom-3 rounded-2xl bg-emerald-600/95 text-white px-4 py-2.5 flex items-center justify-center gap-2 text-sm font-extrabold shadow-md">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>تم إتقان كتابة الحرف ({targetChar}) بنجاح</span>
            </div>
          )}
        </div>

        <div className="w-full max-w-[340px] grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleClear}
            disabled={completed}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl border-2 border-amber-300 bg-white hover:bg-amber-50 disabled:opacity-50 text-[#4E2609] text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {hasInk ? <Eraser className="w-4 h-4 shrink-0" /> : <RotateCcw className="w-4 h-4 shrink-0" />}
            <span>مسح وإعادة</span>
          </button>

          <button
            type="button"
            onClick={handleVerifyTracing}
            disabled={completed}
            data-testid={`verify-tracing-${targetChar}`}
            className="min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#78350F] hover:bg-[#5C2D0C] disabled:opacity-50 text-amber-50 text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>تحقق من كتابتي</span>
          </button>
        </div>

        {evaluation && (
          <div
            role="status"
            className={`w-full max-w-[340px] p-4 rounded-2xl border text-sm font-bold text-center ${
              evaluation.passed
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-300 text-[#78350F]'
            }`}
          >
            {evaluation.messageAr}
          </div>
        )}
      </div>
    </div>
  );
};
