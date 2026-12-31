import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, Hand, RotateCcw } from 'lucide-react';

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

/**
 * Splits large matching sets (e.g. Ocean Day 10: 15 pairs A–O, Day 9: 7 pairs A–G)
 * into balanced mini-boards of at most 5 pairs so capital tiles sit directly above
 * their target lowercase slots without requiring long drags or scrolling mid-drag.
 */
export function groupCaseMatchPairs(
  pairs: readonly CaseMatchPair[],
  maxGroupSize = 5
): CaseMatchPair[][] {
  if (pairs.length <= 6 || pairs.length <= maxGroupSize) {
    return pairs.length > 0 ? [[...pairs]] : [];
  }

  const groupCount = Math.ceil(pairs.length / maxGroupSize);
  const baseSize = Math.floor(pairs.length / groupCount);
  const extra = pairs.length % groupCount;

  const groups: CaseMatchPair[][] = [];
  let cursor = 0;
  for (let i = 0; i < groupCount; i += 1) {
    const size = baseSize + (i < extra ? 1 : 0);
    groups.push(pairs.slice(cursor, cursor + size));
    cursor += size;
  }
  return groups;
}

const ARABIC_DIGIT_MAP = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'] as const;

function toArabicNum(value: number): string {
  return String(value).replace(/\d/g, (d) => ARABIC_DIGIT_MAP[Number(d)] ?? d);
}

function findScrollableAncestor(el: HTMLElement | null): HTMLElement | null {
  let node = el?.parentElement ?? null;
  while (node && node !== document.body && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if (
      (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
      node.scrollHeight > node.clientHeight + 2
    ) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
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

  const rootRef = useRef<HTMLDivElement | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const draggingUpperRef = useRef<string | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const dragPointRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingMovementRef = useRef(false);
  const dropRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const scrollAncestorRef = useRef<HTMLElement | null>(null);
  const autoScrollRafRef = useRef<number | null>(null);
  const wrongTimerRef = useRef<number | null>(null);

  const pairGroups = useMemo(() => groupCaseMatchPairs(pairs, 5), [pairs]);
  const isGrouped = pairGroups.length > 1;

  const groupedLowercaseTargets = useMemo(
    () => pairGroups.map((group) => orderLowercaseTargets(group)),
    [pairGroups]
  );

  const allLowercaseTargets = useMemo(
    () => groupedLowercaseTargets.flat(),
    [groupedLowercaseTargets]
  );

  const matchedByLower = useMemo(() => {
    const map: Record<string, string> = {};
    for (const [upper, lower] of Object.entries(matchedPairs)) {
      if (lower) map[lower] = upper;
    }
    return map;
  }, [matchedPairs]);

  const matchedCount = useMemo(
    () => pairs.filter((p) => matchedPairs[p.uppercase] === p.lowercase).length,
    [pairs, matchedPairs]
  );
  const allMatched = pairs.length > 0 && matchedCount === pairs.length;

  const findLowerTargetAtPoint = useCallback(
    (clientX: number, clientY: number): string | null => {
      let bestLower: string | null = null;
      let bestDistSq = Number.POSITIVE_INFINITY;
      const pad = 10;

      for (const lower of allLowercaseTargets) {
        const el = dropRefs.current[lower];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          clientX >= rect.left - pad &&
          clientX <= rect.right + pad &&
          clientY >= rect.top - pad &&
          clientY <= rect.bottom + pad
        ) {
          const cx = (rect.left + rect.right) / 2;
          const cy = (rect.top + rect.bottom) / 2;
          const distSq = (clientX - cx) ** 2 + (clientY - cy) ** 2;
          if (distSq < bestDistSq) {
            bestDistSq = distSq;
            bestLower = lower;
          }
        }
      }
      return bestLower;
    },
    [allLowercaseTargets]
  );

  const stopAutoScroll = useCallback(() => {
    if (autoScrollRafRef.current !== null) {
      window.cancelAnimationFrame(autoScrollRafRef.current);
      autoScrollRafRef.current = null;
    }
  }, []);

  const attemptPair = useCallback(
    (uppercase: string, targetLowercase: string) => {
      // Reject dropping into an already solved target
      if (matchedByLower[targetLowercase]) return;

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
        if (wrongTimerRef.current !== null) {
          window.clearTimeout(wrongTimerRef.current);
        }
        wrongTimerRef.current = window.setTimeout(() => {
          setWrongSnapLower((curr) => (curr === targetLowercase ? null : curr));
          wrongTimerRef.current = null;
        }, 450);
      }
    },
    [matchedByLower, onMatchError, onMatchSuccess]
  );

  const clearDragState = useCallback(() => {
    stopAutoScroll();
    activePointerIdRef.current = null;
    draggingUpperRef.current = null;
    dragStartRef.current = null;
    dragPointRef.current = null;
    isDraggingMovementRef.current = false;
    scrollAncestorRef.current = null;
    setDraggingUpper(null);
    setDragCoords(null);
    setHoveredLower(null);
  }, [stopAutoScroll]);

  const startAutoScrollLoop = useCallback(() => {
    if (autoScrollRafRef.current !== null) return;

    const tick = () => {
      const point = dragPointRef.current;
      if (!draggingUpperRef.current || !point) {
        autoScrollRafRef.current = null;
        return;
      }

      const edgeThreshold = 68;
      const maxSpeed = 10;
      const scroller = scrollAncestorRef.current;

      if (scroller) {
        const rect = scroller.getBoundingClientRect();
        const distTop = point.y - rect.top;
        const distBottom = rect.bottom - point.y;

        if (distTop < edgeThreshold && scroller.scrollTop > 0) {
          const factor = Math.max(0.25, 1 - Math.max(0, distTop) / edgeThreshold);
          scroller.scrollTop -= Math.ceil(maxSpeed * factor);
        } else if (
          distBottom < edgeThreshold &&
          scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight
        ) {
          const factor = Math.max(0.25, 1 - Math.max(0, distBottom) / edgeThreshold);
          scroller.scrollTop += Math.ceil(maxSpeed * factor);
        }
      } else {
        const distTop = point.y;
        const distBottom = window.innerHeight - point.y;
        if (distTop < edgeThreshold && window.scrollY > 0) {
          const factor = Math.max(0.25, 1 - Math.max(0, distTop) / edgeThreshold);
          window.scrollBy(0, -Math.ceil(maxSpeed * factor));
        } else if (
          distBottom < edgeThreshold &&
          window.scrollY + window.innerHeight < document.documentElement.scrollHeight
        ) {
          const factor = Math.max(0.25, 1 - Math.max(0, distBottom) / edgeThreshold);
          window.scrollBy(0, Math.ceil(maxSpeed * factor));
        }
      }

      setHoveredLower(findLowerTargetAtPoint(point.x, point.y));
      autoScrollRafRef.current = window.requestAnimationFrame(tick);
    };

    autoScrollRafRef.current = window.requestAnimationFrame(tick);
  }, [findLowerTargetAtPoint]);

  // Global pointer tracking during an active drag so drags never stick on Safari/Android/Samsung Internet
  useEffect(() => {
    if (!draggingUpper) return;

    const handleWindowMove = (e: PointerEvent) => {
      if (activePointerIdRef.current !== e.pointerId || !draggingUpperRef.current) return;
      if (e.cancelable) e.preventDefault();
      if (dragStartRef.current) {
        const moved = Math.hypot(
          e.clientX - dragStartRef.current.x,
          e.clientY - dragStartRef.current.y
        );
        if (moved > 6) {
          isDraggingMovementRef.current = true;
        }
      }
      dragPointRef.current = { x: e.clientX, y: e.clientY };
      setDragCoords({ x: e.clientX, y: e.clientY });
      setHoveredLower(findLowerTargetAtPoint(e.clientX, e.clientY));
    };

    const handleWindowUp = (e: PointerEvent) => {
      if (activePointerIdRef.current !== e.pointerId) return;
      const upper = draggingUpperRef.current;
      const targetLower = findLowerTargetAtPoint(e.clientX, e.clientY);
      const didDrag = isDraggingMovementRef.current;

      clearDragState();

      if (!upper) return;
      if (targetLower) {
        attemptPair(upper, targetLower);
      } else if (!didDrag) {
        // Accessibility fallback: tap capital tile, then tap lowercase target
        setSelectedUpper((prev) => (prev === upper ? null : upper));
      }
    };

    const handleWindowCancel = () => {
      clearDragState();
    };

    window.addEventListener('pointermove', handleWindowMove, { passive: false });
    window.addEventListener('pointerup', handleWindowUp);
    window.addEventListener('pointercancel', handleWindowCancel);

    return () => {
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowUp);
      window.removeEventListener('pointercancel', handleWindowCancel);
      stopAutoScroll();
    };
  }, [draggingUpper, findLowerTargetAtPoint, attemptPair, clearDragState, stopAutoScroll]);

  useEffect(() => {
    return () => {
      stopAutoScroll();
      if (wrongTimerRef.current !== null) {
        window.clearTimeout(wrongTimerRef.current);
      }
    };
  }, [stopAutoScroll]);

  const handleCapitalPointerDown = (
    uppercase: string,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (matchedPairs[uppercase]) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    if (typeof e.currentTarget.setPointerCapture === 'function') {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore on synthetic events or browsers that reject capture on sticky/scrolling nodes
      }
    }
    scrollAncestorRef.current = findScrollableAncestor(rootRef.current);
    activePointerIdRef.current = e.pointerId;
    draggingUpperRef.current = uppercase;
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    dragPointRef.current = { x: e.clientX, y: e.clientY };
    isDraggingMovementRef.current = false;
    setDraggingUpper(uppercase);
    setDragCoords({ x: e.clientX, y: e.clientY });
    setHoveredLower(null);
    startAutoScrollLoop();
  };

  const getGridColsClass = (count: number) => {
    if (count >= 5) return 'grid-cols-5';
    if (count === 4) return 'grid-cols-4';
    if (count === 3) return 'grid-cols-3';
    if (count === 2) return 'grid-cols-2';
    return 'grid-cols-1';
  };

  const renderCapitalButton = (p: CaseMatchPair, compact: boolean) => {
    const isMatched = Boolean(matchedPairs[p.uppercase]);
    const isSelected = selectedUpper === p.uppercase;
    const isBeingDragged = draggingUpper === p.uppercase;

    if (compact && isMatched) {
      return (
        <div
          key={p.uppercase}
          aria-hidden="true"
          className="min-h-[48px] sm:min-h-[58px] rounded-xl sm:rounded-2xl border border-emerald-200 bg-emerald-50/70 text-emerald-600 flex items-center justify-center select-none"
        >
          <Check className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
      );
    }

    if (isMatched) return null;

    return (
      <button
        key={p.uppercase}
        type="button"
        data-drag-capital={p.uppercase}
        aria-pressed={isSelected}
        onPointerDown={(e) => handleCapitalPointerDown(p.uppercase, e)}
        className={`${
          compact
            ? 'w-full min-h-[48px] sm:min-h-[58px] px-1 py-2 rounded-xl sm:rounded-2xl text-xl sm:text-2xl'
            : 'min-w-[64px] min-h-[60px] px-5 py-3 rounded-2xl text-2xl'
        } border-2 font-extrabold transition-transform touch-none select-none cursor-grab active:cursor-grabbing flex items-center justify-center ${
          isBeingDragged
            ? isOcean
              ? 'opacity-40 scale-95 border-sky-500 bg-sky-100 text-[#0C4A6E]'
              : 'opacity-40 scale-95 border-amber-500 bg-amber-100 text-[#4E2609]'
            : isSelected
            ? isOcean
              ? 'border-[#0369A1] bg-sky-200 text-[#0C4A6E] scale-[1.04] shadow-md ring-2 ring-sky-300'
              : 'border-[#78350F] bg-amber-300 text-[#451A03] scale-[1.04] shadow-md ring-2 ring-amber-300'
            : isOcean
            ? 'border-sky-300 bg-white hover:bg-sky-50 text-[#0C4A6E] shadow-xs'
            : 'border-amber-400 bg-white hover:bg-amber-100 text-[#4E2609] shadow-xs'
        }`}
      >
        {p.uppercase}
      </button>
    );
  };

  const renderLowercaseSlot = (lower: string, compact: boolean) => {
    const matchedUpper = matchedByLower[lower];
    const isHovered = hoveredLower === lower && !matchedUpper;
    const isWrongSnap = wrongSnapLower === lower;
    const isTapTargetReady = Boolean(selectedUpper && !matchedUpper);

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
        className={`${
          compact
            ? 'w-full min-h-[64px] sm:min-h-[78px] px-1 py-2 rounded-xl sm:rounded-2xl gap-0.5'
            : 'min-h-[80px] p-3 rounded-2xl gap-1'
        } border-2 flex flex-col items-center justify-center transition-all touch-pan-y select-none ${
          matchedUpper
            ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
            : isWrongSnap
            ? 'border-rose-500 bg-rose-50 text-rose-900 scale-95'
            : isHovered
            ? isOcean
              ? 'border-[#0369A1] bg-sky-100 text-[#0C4A6E] scale-[1.03] shadow-sm'
              : 'border-amber-600 bg-amber-100 text-[#451A03] scale-[1.03] shadow-sm'
            : isTapTargetReady
            ? isOcean
              ? 'border-solid border-[#0369A1] bg-sky-50/70 ring-2 ring-sky-200 text-[#0C4A6E]'
              : 'border-solid border-amber-600 bg-amber-50/70 ring-2 ring-amber-200 text-[#4E2609]'
            : isOcean
            ? 'border-dashed border-sky-400 bg-white hover:border-[#0369A1] text-[#0C4A6E]'
            : 'border-dashed border-amber-400 bg-white hover:border-amber-600 text-[#4E2609]'
        } ${isTapTargetReady ? 'cursor-pointer' : 'cursor-default'}`}
      >
        <span
          className={`${
            compact ? 'text-2xl sm:text-3xl' : 'text-3xl'
          } font-extrabold leading-none`}
        >
          {lower}
        </span>
        {matchedUpper ? (
          <span
            dir="ltr"
            className={`${
              compact ? 'text-[10px] sm:text-xs' : 'text-xs'
            } font-extrabold text-emerald-700 mt-0.5 leading-tight whitespace-nowrap`}
          >
            {matchedUpper} ↔ {lower} ✓
          </span>
        ) : (
          <span
            className={`${
              compact ? 'text-[10px] sm:text-[11px]' : 'text-[11px]'
            } font-bold leading-tight text-center ${
              isOcean ? 'text-[#0369A1]/85' : 'text-amber-800/75'
            }`}
          >
            {isHovered
              ? 'أفلت'
              : isTapTargetReady
              ? 'اضغط هنا'
              : compact
              ? 'أفلت هنا'
              : 'اسحب الحرف الكبير هنا'}
          </span>
        )}
      </button>
    );
  };

  return (
    <div ref={rootRef} className="space-y-3 sm:space-y-4 touch-pan-y">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className={`flex items-center gap-2 text-xs sm:text-sm font-semibold ${
            isOcean ? 'text-[#0C4A6E]' : 'text-amber-900'
          }`}
        >
          <Hand
            className={`w-4 h-4 shrink-0 ${isOcean ? 'text-[#0369A1]' : 'text-amber-700'}`}
          />
          <span>
            {selectedUpper
              ? `اخترت (${selectedUpper}) — اضغط الآن على الحرف الصغير المطابق`
              : 'اسحب الحرف الكبير فوق الصغير، أو اضغط الكبير ثم الصغير'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-xl border text-xs font-extrabold whitespace-nowrap ${
              allMatched
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : isOcean
                ? 'bg-sky-50 border-sky-200 text-[#0C4A6E]'
                : 'bg-amber-50 border-amber-200 text-[#78350F]'
            }`}
          >
            {toArabicNum(matchedCount)} / {toArabicNum(pairs.length)}
          </span>

          {Object.keys(matchedPairs).length > 0 && (
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setSelectedUpper(null);
                onResetMatches();
              }}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl border bg-white text-xs font-bold flex items-center gap-1.5 cursor-pointer touch-pan-y ${
                isOcean
                  ? 'border-sky-300 hover:bg-sky-50 text-[#0C4A6E]'
                  : 'border-amber-300 hover:bg-amber-50 text-[#4E2609]'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>إعادة</span>
            </button>
          )}
        </div>
      </div>

      {isGrouped ? (
        <div className="space-y-3 sm:space-y-4 touch-pan-y">
          {pairGroups.map((group, groupIdx) => {
            const lowerTargets = groupedLowercaseTargets[groupIdx] ?? [];
            const groupMatchedCount = group.filter(
              (p) => matchedPairs[p.uppercase] === p.lowercase
            ).length;
            const groupDone = group.length > 0 && groupMatchedCount === group.length;
            const firstLetter = group[0]?.uppercase ?? '';
            const lastLetter = group[group.length - 1]?.uppercase ?? '';
            const gridColsClass = getGridColsClass(group.length);

            return (
              <section
                key={`${firstLetter}-${lastLetter}`}
                data-match-group={`${firstLetter}-${lastLetter}`}
                className={`rounded-2xl border p-2.5 sm:p-4 space-y-2 sm:space-y-2.5 touch-pan-y transition-colors ${
                  groupDone
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : isOcean
                    ? 'bg-sky-50/60 border-sky-200'
                    : 'bg-amber-50/60 border-amber-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div
                    className={`text-xs font-extrabold flex items-center gap-1.5 ${
                      groupDone
                        ? 'text-emerald-800'
                        : isOcean
                        ? 'text-[#0C4A6E]'
                        : 'text-[#78350F]'
                    }`}
                  >
                    <span>المجموعة {toArabicNum(groupIdx + 1)}:</span>
                    <span dir="ltr" className="font-black">
                      {firstLetter} – {lastLetter}
                    </span>
                  </div>
                  <span
                    className={`text-[11px] font-extrabold inline-flex items-center gap-1 ${
                      groupDone
                        ? 'text-emerald-700'
                        : isOcean
                        ? 'text-[#0369A1]'
                        : 'text-amber-800'
                    }`}
                  >
                    {groupDone ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>مكتملة</span>
                      </>
                    ) : (
                      <span>
                        {toArabicNum(groupMatchedCount)} / {toArabicNum(group.length)}
                      </span>
                    )}
                  </span>
                </div>

                {/* Capital row directly above its lowercase targets for short, effortless drag/tap */}
                <div
                  dir="ltr"
                  className={`grid ${gridColsClass} gap-1.5 sm:gap-2.5 touch-pan-y`}
                >
                  {group.map((p) => renderCapitalButton(p, true))}
                </div>

                <div
                  dir="ltr"
                  className={`grid ${gridColsClass} gap-1.5 sm:gap-2.5 pt-0.5 touch-pan-y`}
                >
                  {lowerTargets.map((lower) => renderLowercaseSlot(lower, true))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <>
          {/* Capital Letters Bank */}
          <div className="space-y-2 touch-pan-y">
            <div className={`text-xs font-bold ${isOcean ? 'text-[#0C4A6E]' : 'text-[#78350F]'}`}>
              الحروف الكبيرة (Capital):
            </div>
            <div
              dir="ltr"
              className={`flex flex-wrap items-center justify-center sm:justify-start gap-2.5 sm:gap-3 min-h-[72px] p-3 rounded-2xl border touch-pan-y ${
                isOcean ? 'bg-sky-50/70 border-sky-200' : 'bg-amber-50/70 border-amber-200'
              }`}
            >
              {allMatched ? (
                <div
                  dir="rtl"
                  className="w-full text-center text-sm font-bold text-emerald-700 flex items-center justify-center gap-2 py-2"
                >
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>تمت مطابقة جميع الحروف بنجاح!</span>
                </div>
              ) : (
                pairs.map((p) => renderCapitalButton(p, false))
              )}
            </div>
          </div>

          {/* Lowercase Drop Slots */}
          <div className="space-y-2 touch-pan-y">
            <div className={`text-xs font-bold ${isOcean ? 'text-[#0C4A6E]' : 'text-[#78350F]'}`}>
              أفلت هنا عند الحرف الصغير (Small):
            </div>
            <div
              dir="ltr"
              className={`grid gap-2.5 sm:gap-3 touch-pan-y ${
                pairs.length <= 2
                  ? 'grid-cols-2'
                  : pairs.length === 3
                  ? 'grid-cols-3'
                  : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
              }`}
            >
              {allLowercaseTargets.map((lower) => renderLowercaseSlot(lower, false))}
            </div>
          </div>
        </>
      )}

      {/* Floating Finger Drag Ghost */}
      {draggingUpper && dragCoords && (
        <div
          aria-hidden="true"
          className={`fixed z-50 pointer-events-none w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border-2 shadow-xl flex items-center justify-center text-2xl font-extrabold -translate-x-1/2 -translate-y-1/2 ${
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
          className={`p-3 rounded-2xl border text-xs sm:text-sm font-bold ${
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
        <div className="p-3 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs sm:text-sm font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>أحسنت! تمت مطابقة جميع الحروف الكبيرة مع الصغيرة.</span>
        </div>
      )}
    </div>
  );
};
