import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Hand, RotateCcw } from 'lucide-react';

export interface CaseMatchPair {
  uppercase: string;
  lowercase: string;
}

export interface CaseDropEvaluation {
  matched: boolean;
  feedbackAr: string;
}

/**
 * Pure matching rule used by both touch drag-and-drop UI and automated tests.
 */
export function evaluateCaseMatchDrop(
  draggedUppercase: string,
  targetLowercase: string
): CaseDropEvaluation {
  const upper = draggedUppercase.trim();
  const lower = targetLowercase.trim();
  const matched =
    upper.length === 1 &&
    lower.length === 1 &&
    upper === upper.toUpperCase() &&
    lower === lower.toLowerCase() &&
    upper.toLowerCase() === lower;

  if (!matched) {
    return {
      matched: false,
      feedbackAr: `حاول مرة أخرى! الحرف الكبير (${upper}) لا يطابق الحرف الصغير (${lower}).`,
    };
  }

  return {
    matched: true,
    feedbackAr: `أحسنت يا بطل! طابقت (${upper}) مع (${lower}) بنجاح.`,
  };
}

/**
 * Produces a deterministic non-identical order for lowercase target slots
 * when 2+ pairs exist so children match by letter identity rather than row position.
 */
export function orderLowercaseTargets(
  pairs: readonly CaseMatchPair[]
): string[] {
  const lowers = pairs.map((p) => p.lowercase);
  if (lowers.length <= 1) return lowers;
  return [...lowers.slice(1), lowers[0]];
}

interface CaseDragMatchExerciseProps {
  pairs: readonly CaseMatchPair[];
  matchedPairs: Readonly<Record<string, string>>; // uppercase -> lowercase
  onMatchSuccess: (uppercase: string, lowercase: string) => void;
  onMatchError?: (uppercase: string, targetLowercase: string) => void;
  onResetMatches: () => void;
  theme?: 'honey' | 'ocean';
}

export const CaseDragMatchExercise: React.FC<CaseDragMatchExerciseProps> = ({
  pairs,
  matchedPairs,
  onMatchSuccess,
  onMatchError,
  onResetMatches,
  theme = 'honey',
}) => {
  const isOcean = theme === 'ocean';
  const [draggingUpper, setDraggingUpper] = useState<string | null>(null);
  const [dragCoords, setDragCoords] = useState<{ x: number; y: number } | null>(null);
  const [selectedUpper, setSelectedUpper] = useState<string | null>(null);
  const [hoveredLower, setHoveredLower] = useState<string | null>(null);
  const [wrongSnapLower, setWrongSnapLower] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const activePointerIdRef = useRef<number | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingMovementRef = useRef(false);
  const dropRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const lowercaseTargets = useMemo(() => orderLowercaseTargets(pairs), [pairs]);

  const unplacedCapitals = pairs.filter((p) => !matchedPairs[p.uppercase]);
  const allMatched = pairs.length > 0 && unplacedCapitals.length === 0;

  const findLowerTargetAtPoint = (clientX: number, clientY: number): string | null => {
    for (const lower of lowercaseTargets) {
      const el = dropRefs.current[lower];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const pad = 8;
      if (
        clientX >= rect.left - pad &&
        clientX <= rect.right + pad &&
        clientY >= rect.top - pad &&
        clientY <= rect.bottom + pad
      ) {
        return lower;
      }
    }
    return null;
  };

  const attemptPair = (uppercase: string, targetLowercase: string) => {
    // Reject dropping into an already solved target
    const alreadyFilledBy = Object.entries(matchedPairs).find(
      ([, l]) => l === targetLowercase
    );
    if (alreadyFilledBy) return;

    const result = evaluateCaseMatchDrop(uppercase, targetLowercase);
    if (result.matched) {
      setFeedback({ ok: true, text: result.feedbackAr });
      setWrongSnapLower(null);
      setSelectedUpper(null);
      onMatchSuccess(uppercase, targetLowercase);
    } else {
      // Snap back to bank immediately with encouraging retry feedback
      setWrongSnapLower(targetLowercase);
      setFeedback({ ok: false, text: result.feedbackAr });
      onMatchError?.(uppercase, targetLowercase);
      setTimeout(() => {
        setWrongSnapLower((curr) => (curr === targetLowercase ? null : curr));
      }, 450);
    }
  };

  const handleCapitalPointerDown = (
    uppercase: string,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (matchedPairs[uppercase]) return;
    e.preventDefault();
    if (typeof e.currentTarget.setPointerCapture === 'function') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore on synthetic events
      }
    }
    activePointerIdRef.current = e.pointerId;
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    isDraggingMovementRef.current = false;
    setDraggingUpper(uppercase);
    setDragCoords({ x: e.clientX, y: e.clientY });
    setHoveredLower(null);
  };

  const handleCapitalPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (activePointerIdRef.current !== e.pointerId || !draggingUpper) return;
    e.preventDefault();
    if (dragStartRef.current) {
      const moved = Math.hypot(
        e.clientX - dragStartRef.current.x,
        e.clientY - dragStartRef.current.y
      );
      if (moved > 6) {
        isDraggingMovementRef.current = true;
      }
    }
    setDragCoords({ x: e.clientX, y: e.clientY });
    const overLower = findLowerTargetAtPoint(e.clientX, e.clientY);
    setHoveredLower(overLower);
  };

  const handleCapitalPointerUp = (
    uppercase: string,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();

    const targetLower = findLowerTargetAtPoint(e.clientX, e.clientY);
    const didDrag = isDraggingMovementRef.current;

    activePointerIdRef.current = null;
    dragStartRef.current = null;
    isDraggingMovementRef.current = false;
    setDraggingUpper(null);
    setDragCoords(null);
    setHoveredLower(null);

    if (targetLower) {
      attemptPair(uppercase, targetLower);
    } else if (!didDrag) {
      // Accessibility fallback: tap capital tile, then tap lowercase target
      setSelectedUpper((prev) => (prev === uppercase ? null : uppercase));
    }
  };

  const handleCapitalPointerCancel = () => {
    activePointerIdRef.current = null;
    dragStartRef.current = null;
    isDraggingMovementRef.current = false;
    setDraggingUpper(null);
    setDragCoords(null);
    setHoveredLower(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className={`flex items-center gap-2 text-sm font-semibold ${
            isOcean ? 'text-[#0C4A6E]' : 'text-amber-900'
          }`}
        >
          <Hand
            className={`w-4 h-4 shrink-0 ${isOcean ? 'text-[#0369A1]' : 'text-amber-700'}`}
          />
          <span>اسحب الحرف الكبير بإصبعك وأفلته فوق الحرف الصغير المطابق له</span>
        </div>

        {Object.keys(matchedPairs).length > 0 && (
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setSelectedUpper(null);
              onResetMatches();
            }}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border bg-white text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              isOcean
                ? 'border-sky-300 hover:bg-sky-50 text-[#0C4A6E]'
                : 'border-amber-300 hover:bg-amber-50 text-[#4E2609]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>إعادة المطابقة</span>
          </button>
        )}
      </div>

      {/* Capital Letters Bank */}
      <div className="space-y-2">
        <div className={`text-xs font-bold ${isOcean ? 'text-[#0C4A6E]' : 'text-[#78350F]'}`}>
          الحروف الكبيرة (Capital):
        </div>
        <div
          className={`flex flex-wrap items-center gap-3 min-h-[72px] p-3 rounded-2xl border ${
            isOcean ? 'bg-sky-50/70 border-sky-200' : 'bg-amber-50/70 border-amber-200'
          }`}
        >
          {unplacedCapitals.length === 0 ? (
            <div className="w-full text-center text-sm font-bold text-emerald-700 flex items-center justify-center gap-2 py-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>تمت مطابقة جميع الحروف بنجاح!</span>
            </div>
          ) : (
            unplacedCapitals.map((p) => {
              const isSelected = selectedUpper === p.uppercase;
              const isBeingDragged = draggingUpper === p.uppercase;
              return (
                <button
                  key={p.uppercase}
                  type="button"
                  data-drag-capital={p.uppercase}
                  onPointerDown={(e) => handleCapitalPointerDown(p.uppercase, e)}
                  onPointerMove={handleCapitalPointerMove}
                  onPointerUp={(e) => handleCapitalPointerUp(p.uppercase, e)}
                  onPointerCancel={handleCapitalPointerCancel}
                  className={`min-w-[68px] min-h-[64px] px-5 py-3 rounded-2xl border-2 text-2xl font-extrabold transition-transform touch-none select-none cursor-grab active:cursor-grabbing ${
                    isBeingDragged
                      ? isOcean
                        ? 'opacity-40 scale-95 border-sky-500 bg-sky-100 text-[#0C4A6E]'
                        : 'opacity-40 scale-95 border-amber-500 bg-amber-100 text-[#4E2609]'
                      : isSelected
                      ? isOcean
                        ? 'border-[#0369A1] bg-sky-200 text-[#0C4A6E] scale-105 shadow-md'
                        : 'border-[#78350F] bg-amber-300 text-[#451A03] scale-105 shadow-md'
                      : isOcean
                      ? 'border-sky-300 bg-white hover:bg-sky-50 text-[#0C4A6E] shadow-xs'
                      : 'border-amber-400 bg-white hover:bg-amber-100 text-[#4E2609] shadow-xs'
                  }`}
                >
                  {p.uppercase}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Lowercase Drop Slots */}
      <div className="space-y-2">
        <div className={`text-xs font-bold ${isOcean ? 'text-[#0C4A6E]' : 'text-[#78350F]'}`}>
          أفلت هنا عند الحرف الصغير (Small):
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {lowercaseTargets.map((lower) => {
            const matchedUpper = Object.entries(matchedPairs).find(
              ([, l]) => l === lower
            )?.[0];
            const isHovered = hoveredLower === lower && !matchedUpper;
            const isWrongSnap = wrongSnapLower === lower;

            return (
              <button
                key={lower}
                type="button"
                ref={(el) => {
                  dropRefs.current[lower] = el;
                }}
                data-drop-lowercase={lower}
                onClick={() => {
                  if (selectedUpper && !matchedUpper) {
                    attemptPair(selectedUpper, lower);
                  }
                }}
                className={`min-h-[84px] p-3 rounded-2xl border-2 flex flex-col items-center justify-center gap-1 transition-all touch-manipulation select-none ${
                  matchedUpper
                    ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                    : isWrongSnap
                    ? 'border-rose-500 bg-rose-50 text-rose-900 scale-95'
                    : isHovered
                    ? isOcean
                      ? 'border-[#0369A1] bg-sky-100 text-[#0C4A6E] scale-[1.03]'
                      : 'border-amber-600 bg-amber-100 text-[#451A03] scale-[1.03]'
                    : isOcean
                    ? 'border-dashed border-sky-400 bg-white hover:border-[#0369A1] text-[#0C4A6E]'
                    : 'border-dashed border-amber-400 bg-white hover:border-amber-600 text-[#4E2609]'
                } ${selectedUpper && !matchedUpper ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <span className="text-3xl font-extrabold leading-none">{lower}</span>
                {matchedUpper ? (
                  <span className="text-xs font-extrabold text-emerald-700 mt-1">
                    {matchedUpper} ↔ {lower} ✓
                  </span>
                ) : (
                  <span
                    className={`text-[11px] font-bold ${
                      isOcean ? 'text-[#0369A1]/80' : 'text-amber-800/70'
                    }`}
                  >
                    {isHovered ? 'أفلت هنا' : 'اسحب الحرف الكبير هنا'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Floating Finger Drag Ghost */}
      {draggingUpper && dragCoords && (
        <div
          aria-hidden="true"
          className={`fixed z-50 pointer-events-none w-16 h-16 rounded-2xl border-2 shadow-xl flex items-center justify-center text-2xl font-extrabold -translate-x-1/2 -translate-y-1/2 ${
            isOcean
              ? 'bg-sky-200 border-[#0369A1] text-[#0C4A6E]'
              : 'bg-amber-400 border-[#4E2609] text-[#451A03]'
          }`}
          style={{ left: dragCoords.x, top: dragCoords.y }}
        >
          {draggingUpper}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`p-3.5 rounded-2xl border text-sm font-bold ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : isOcean
              ? 'bg-sky-50 border-sky-300 text-[#0C4A6E]'
              : 'bg-amber-50 border-amber-300 text-[#78350F]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {allMatched && !feedback && (
        <div className="p-3.5 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-sm font-bold">
          أحسنت! تمت مطابقة جميع الحروف الكبيرة مع الصغيرة.
        </div>
      )}
    </div>
  );
};
