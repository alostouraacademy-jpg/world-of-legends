import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Sparkles } from 'lucide-react';
import type { MathClassroomThemeId } from './NumberTracingCanvas';

const ARABIC_NUMERALS: Record<number, string> = {
  0: '٠',
  1: '١',
  2: '٢',
  3: '٣',
  4: '٤',
  5: '٥',
  6: '٦',
  7: '٧',
  8: '٨',
  9: '٩',
  10: '١٠',
};

const SLOT_ORDINAL_LABELS = ['الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس'];

export function toArabicNumberDisplay(n: number): string {
  return ARABIC_NUMERALS[n] ?? String(n);
}

/**
 * Pure placement check for immediate snap-back verification.
 * Dropping a number into an incorrect slot index returns `valid: false` so the UI snaps it back.
 */
export function checkOrderSlotPlacement(params: {
  draggedNumber: number;
  slotIndex: number;
  expectedSequence: readonly number[];
}): { valid: boolean; expectedAtSlot: number | undefined } {
  const expectedAtSlot = params.expectedSequence[params.slotIndex];
  return {
    valid: expectedAtSlot === params.draggedNumber,
    expectedAtSlot,
  };
}

export function isOrderSequenceComplete(
  placedSlots: readonly (number | null)[],
  expectedSequence: readonly number[]
): boolean {
  if (placedSlots.length !== expectedSequence.length) return false;
  return expectedSequence.every((expected, idx) => placedSlots[idx] === expected);
}

export type OrderClassroomThemeId = MathClassroomThemeId | 'fun' | 'train';

interface SingleOrderTrackProps {
  trackId: 'asc' | 'desc';
  direction: 'ascending' | 'descending';
  promptAr: string;
  items: readonly number[];
  expectedSequence: readonly number[];
  currentOrder: (number | null)[];
  classroomTheme: OrderClassroomThemeId;
  onOrderChange: (nextSlots: (number | null)[]) => void;
  onPlacementError?: () => void;
  onTrackComplete?: () => void;
  onReset: () => void;
}

const TRACK_PALETTES: Record<
  OrderClassroomThemeId,
  {
    surface: string;
    border: string;
    heading: string;
    subtext: string;
    cardIdle: string;
    cardSelected: string;
    slotIdle: string;
    slotFilled: string;
    dotColor: string;
    resetBtn: string;
    ghostCard: string;
  }
> = {
  honey: {
    surface: 'bg-[#FFFDF7]',
    border: 'border-amber-200',
    heading: 'text-[#4E2609]',
    subtext: 'text-[#78350F]',
    cardIdle:
      'bg-amber-50 border-amber-300 text-[#4E2609] hover:border-amber-500 hover:bg-amber-100/70',
    cardSelected: 'bg-[#78350F] border-[#4E2609] text-amber-50 scale-[1.03] shadow-sm',
    slotIdle: 'border-dashed border-amber-300 bg-white text-amber-900/70',
    slotFilled: 'border-emerald-400 bg-emerald-50 text-emerald-900',
    dotColor: 'bg-amber-500',
    resetBtn: 'border-amber-300 bg-white hover:bg-amber-50 text-[#4E2609]',
    ghostCard: 'bg-[#78350F] text-amber-50 border-[#4E2609]',
  },
  ocean: {
    surface: 'bg-[#F0FDFA]',
    border: 'border-cyan-200',
    heading: 'text-[#0C4A6E]',
    subtext: 'text-[#0F766E]',
    cardIdle:
      'bg-cyan-50 border-cyan-300 text-[#0C4A6E] hover:border-cyan-500 hover:bg-cyan-100/70',
    cardSelected: 'bg-[#0C4A6E] border-[#082F49] text-sky-50 scale-[1.03] shadow-sm',
    slotIdle: 'border-dashed border-cyan-300 bg-white text-cyan-900/70',
    slotFilled: 'border-emerald-400 bg-emerald-50 text-emerald-900',
    dotColor: 'bg-cyan-600',
    resetBtn: 'border-cyan-300 bg-white hover:bg-cyan-50 text-[#0C4A6E]',
    ghostCard: 'bg-[#0C4A6E] text-sky-50 border-[#082F49]',
  },
  train: {
    surface: 'bg-[#EFF6FF]',
    border: 'border-blue-200',
    heading: 'text-[#1E3A8A]',
    subtext: 'text-[#C2410C]',
    cardIdle:
      'bg-orange-50 border-orange-300 text-[#1E3A8A] hover:border-orange-500 hover:bg-orange-100/70',
    cardSelected: 'bg-[#2563EB] border-[#1E3A8A] text-white scale-[1.03] shadow-sm',
    slotIdle: 'border-dashed border-blue-300 bg-white text-blue-900/70',
    slotFilled: 'border-emerald-400 bg-emerald-50 text-emerald-900',
    dotColor: 'bg-[#EA580C]',
    resetBtn: 'border-blue-300 bg-white hover:bg-blue-50 text-[#1E3A8A]',
    ghostCard: 'bg-[#2563EB] text-white border-[#1E3A8A]',
  },
  fun: {
    surface: 'bg-[#FDF4FF]',
    border: 'border-fuchsia-200',
    heading: 'text-[#6B21A8]',
    subtext: 'text-[#BE185D]',
    cardIdle:
      'bg-fuchsia-50 border-fuchsia-300 text-[#6B21A8] hover:border-fuchsia-500 hover:bg-fuchsia-100/70',
    cardSelected: 'bg-[#A855F7] border-[#6B21A8] text-white scale-[1.03] shadow-sm',
    slotIdle: 'border-dashed border-fuchsia-300 bg-white text-purple-900/70',
    slotFilled: 'border-emerald-400 bg-emerald-50 text-emerald-900',
    dotColor: 'bg-[#EC4899]',
    resetBtn: 'border-fuchsia-300 bg-white hover:bg-fuchsia-50 text-[#6B21A8]',
    ghostCard: 'bg-[#A855F7] text-white border-[#6B21A8]',
  },
};

const SingleOrderTrack: React.FC<SingleOrderTrackProps> = ({
  trackId,
  direction,
  promptAr,
  items,
  expectedSequence,
  currentOrder,
  classroomTheme,
  onOrderChange,
  onPlacementError,
  onTrackComplete,
  onReset,
}) => {
  const palette = TRACK_PALETTES[classroomTheme];
  const slotRefs = useRef<Record<number, HTMLButtonElement | null>>({});
  const dragStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const wasSelectedBeforeDownRef = useRef<number | null>(null);
  const handledByPointerRef = useRef(false);

  const [selectedCard, setSelectedCard] = useState<number | null>(null);
  const [draggingCard, setDraggingCard] = useState<{
    num: number;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);
  const [snapErrorSlot, setSnapErrorSlot] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const placedSet = useMemo(
    () => new Set(currentOrder.filter((v): v is number => typeof v === 'number')),
    [currentOrder]
  );

  const availableItems = useMemo(
    () => items.filter((num) => !placedSet.has(num)),
    [items, placedSet]
  );

  const isComplete = isOrderSequenceComplete(currentOrder, expectedSequence);

  const attemptPlacement = (num: number, slotIndex: number) => {
    if (currentOrder[slotIndex] !== null) return;
    const check = checkOrderSlotPlacement({
      draggedNumber: num,
      slotIndex,
      expectedSequence,
    });

    if (!check.valid) {
      // Immediate snap-back + encouraging guidance
      setSnapErrorSlot(slotIndex);
      setTimeout(() => {
        setSnapErrorSlot((prev) => (prev === slotIndex ? null : prev));
      }, 650);
      setFeedback({
        ok: false,
        message:
          direction === 'ascending'
            ? `ترتيب تصاعدي! تذكّر نبدأ بالأصغر ثم الأكبر، ترتد البطاقة (${toArabicNumberDisplay(num)}) لتجربة مربع آخر.`
            : `ترتيب تنازلي! تذكّر نبدأ بالأكبر ثم الأصغر، ترتد البطاقة (${toArabicNumberDisplay(num)}) لتجربة مربع آخر.`,
      });
      setSelectedCard(null);
      onPlacementError?.();
      return;
    }

    const nextSlots = [...currentOrder];
    nextSlots[slotIndex] = num;
    onOrderChange(nextSlots);
    setSelectedCard(null);

    if (isOrderSequenceComplete(nextSlots, expectedSequence)) {
      setFeedback({
        ok: true,
        message:
          direction === 'ascending'
            ? 'ممتاز! رتّبت الأعداد تصاعديًا من الأصغر إلى الأكبر.'
            : 'رائع! رتّبت الأعداد تنازليًا من الأكبر إلى الأصغر.',
      });
      onTrackComplete?.();
    } else {
      setFeedback({
        ok: true,
        message: `أحسنت! وضعنا (${toArabicNumberDisplay(num)}) في مكانه الصحيح.`,
      });
    }
  };

  const handlePointerDown = (
    num: number,
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (placedSet.has(num)) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
    dragStartPosRef.current = { x: e.clientX, y: e.clientY };
    wasSelectedBeforeDownRef.current = selectedCard;
    handledByPointerRef.current = false;
    setSelectedCard(num);
    setDraggingCard({ num, x: e.clientX, y: e.clientY, moved: false });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingCard) return;
    e.preventDefault();
    const start = dragStartPosRef.current;
    const dist = start ? Math.hypot(e.clientX - start.x, e.clientY - start.y) : 0;
    const moved = draggingCard.moved || dist > 6;
    setDraggingCard((prev) =>
      prev ? { ...prev, x: e.clientX, y: e.clientY, moved } : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!draggingCard) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if release is unnecessary
    }

    const { num, x, y, moved } = draggingCard;
    const start = dragStartPosRef.current;
    const didMove = moved || (start ? Math.hypot(x - start.x, y - start.y) > 6 : false);
    const wasSelected = wasSelectedBeforeDownRef.current === num;
    dragStartPosRef.current = null;
    handledByPointerRef.current = true;
    setDraggingCard(null);

    let hitSlotIdx: number | null = null;
    if (didMove) {
      for (let idx = 0; idx < expectedSequence.length; idx++) {
        const el = slotRefs.current[idx];
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (
          x >= rect.left - 12 &&
          x <= rect.right + 12 &&
          y >= rect.top - 12 &&
          y <= rect.bottom + 12
        ) {
          hitSlotIdx = idx;
          break;
        }
      }
    }

    if (hitSlotIdx !== null) {
      attemptPlacement(num, hitSlotIdx);
    } else if (!didMove && wasSelected) {
      setSelectedCard(null);
    } else {
      // Tap selects the card; drop outside target slot snaps back while keeping selection
      setSelectedCard(num);
    }
  };

  const getSlotHint = (idx: number) => {
    const base = SLOT_ORDINAL_LABELS[idx] ?? `المركز ${idx + 1}`;
    if (idx === 0) {
      return direction === 'ascending' ? `${base} (الأصغر)` : `${base} (الأكبر)`;
    }
    if (idx === expectedSequence.length - 1) {
      return direction === 'ascending' ? `${base} (الأكبر)` : `${base} (الأصغر)`;
    }
    return base;
  };

  return (
    <div
      data-testid={`order-drag-track-${trackId}`}
      className={`p-4 sm:p-5 rounded-3xl border ${palette.border} ${palette.surface} space-y-4 select-none`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <div className={`text-base sm:text-lg font-extrabold ${palette.heading}`}>
            {promptAr}
          </div>
          <div className={`text-xs font-bold flex items-center gap-1.5 ${palette.subtext}`}>
            <span>اسحب البطاقة إلى مربعها الصحيح</span>
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>أو اضغط البطاقة ثم المربع</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setSelectedCard(null);
            setFeedback(null);
            setSnapErrorSlot(null);
            onReset();
          }}
          className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-xs font-extrabold flex items-center gap-1.5 cursor-pointer ${palette.resetBtn}`}
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>إعادة الترتيب</span>
        </button>
      </div>

      {/* Draggable Cards Pool */}
      <div className="flex flex-wrap items-center justify-center gap-3 min-h-[76px] p-3 rounded-2xl bg-white/80 border border-slate-200/80">
        {availableItems.length === 0 ? (
          <div className="text-sm font-bold text-emerald-700 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>تم ترتيب جميع البطاقات بنجاح!</span>
          </div>
        ) : (
          availableItems.map((num) => {
            const isSelected = selectedCard === num;
            const isDragging = draggingCard?.num === num && draggingCard.moved;
            return (
              <button
                key={num}
                type="button"
                data-testid={`order-card-${trackId}-${num}`}
                onPointerDown={(e) => handlePointerDown(num, e)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onClick={() => {
                  if (handledByPointerRef.current) {
                    handledByPointerRef.current = false;
                    return;
                  }
                  setSelectedCard((prev) => (prev === num ? null : num));
                }}
                className={`min-w-[78px] min-h-[68px] px-3.5 py-2 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition-transform touch-none select-none cursor-grab active:cursor-grabbing ${
                  isDragging
                    ? 'opacity-40 scale-95'
                    : isSelected
                    ? palette.cardSelected
                    : palette.cardIdle
                }`}
              >
                <span className="text-2xl font-extrabold leading-none tabular-nums">
                  {toArabicNumberDisplay(num)}
                </span>
                <div
                  className="flex flex-wrap items-center justify-center gap-1 max-w-[70px]"
                  aria-hidden="true"
                >
                  {Array.from({ length: num }, (_, dIdx) => (
                    <span
                      key={dIdx}
                      className={`w-2 h-2 rounded-full ${
                        isSelected ? 'bg-white/90' : palette.dotColor
                      }`}
                    />
                  ))}
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Target Drop Slots */}
      <div
        className={`grid gap-3 ${
          expectedSequence.length === 4 ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'
        }`}
      >
        {expectedSequence.map((_, idx) => {
          const placedVal = currentOrder[idx] ?? null;
          const isSnapError = snapErrorSlot === idx;
          return (
            <button
              key={idx}
              ref={(el) => {
                slotRefs.current[idx] = el;
              }}
              type="button"
              data-testid={`order-slot-${trackId}-${idx}`}
              onClick={() => {
                if (placedVal !== null) return;
                if (selectedCard !== null) {
                  attemptPlacement(selectedCard, idx);
                }
              }}
              className={`min-h-[96px] p-3 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                isSnapError
                  ? 'border-rose-500 bg-rose-50 text-rose-800 scale-[0.97]'
                  : placedVal !== null
                  ? palette.slotFilled
                  : selectedCard !== null
                  ? `${palette.slotIdle} ring-2 ring-amber-400/50`
                  : palette.slotIdle
              }`}
            >
              <span className="text-[11px] font-bold opacity-85">
                {getSlotHint(idx)}
              </span>

              {placedVal !== null ? (
                <div className="flex flex-col items-center gap-1">
                  <span className="text-3xl font-extrabold leading-none tabular-nums">
                    {toArabicNumberDisplay(placedVal)}
                  </span>
                  <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>صحيح</span>
                  </span>
                </div>
              ) : (
                <span className="text-xs font-extrabold opacity-75">
                  {selectedCard !== null ? 'اضغط لوضع البطاقة' : 'أسقط هنا'}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          data-testid={`order-feedback-${trackId}`}
          className={`p-3 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-2 ${
            feedback.ok
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>{feedback.message}</span>
        </div>
      )}

      {isComplete && (
        <div className="text-xs font-extrabold text-emerald-700 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>تم إكمال هذا الترتيب بنجاح!</span>
        </div>
      )}

      {draggingCard && draggingCard.moved && (
        <div
          style={{
            left: draggingCard.x - 36,
            top: draggingCard.y - 36,
          }}
          className={`fixed z-50 w-[72px] h-[72px] rounded-2xl border-2 flex items-center justify-center text-3xl font-extrabold shadow-xl pointer-events-none tabular-nums ${palette.ghostCard}`}
        >
          {toArabicNumberDisplay(draggingCard.num)}
        </div>
      )}
    </div>
  );
};

interface NumberOrderDragExerciseProps {
  promptAscAr: string;
  promptDescAr: string;
  ascendingItems: readonly number[];
  descendingItems: readonly number[];
  correctAscending: readonly number[];
  correctDescending: readonly number[];
  ascendingValue: number[];
  descendingValue: number[];
  classroomTheme?: OrderClassroomThemeId;
  onChangeAscending: (next: number[]) => void;
  onChangeDescending: (next: number[]) => void;
  onOrderError?: () => void;
  onTrackComplete?: () => void;
}

export const NumberOrderDragExercise: React.FC<NumberOrderDragExerciseProps> = ({
  promptAscAr,
  promptDescAr,
  ascendingItems,
  descendingItems,
  correctAscending,
  correctDescending,
  ascendingValue,
  descendingValue,
  classroomTheme = 'honey',
  onChangeAscending,
  onChangeDescending,
  onOrderError,
  onTrackComplete,
}) => {
  const [ascSlots, setAscSlots] = useState<(number | null)[]>(() =>
    correctAscending.map((_, idx) => ascendingValue[idx] ?? null)
  );
  const [descSlots, setDescSlots] = useState<(number | null)[]>(() =>
    correctDescending.map((_, idx) => descendingValue[idx] ?? null)
  );

  const handleAscChange = (next: (number | null)[]) => {
    setAscSlots(next);
    if (isOrderSequenceComplete(next, correctAscending)) {
      onChangeAscending(next.filter((v): v is number => typeof v === 'number'));
    } else {
      onChangeAscending([]);
    }
  };

  const handleDescChange = (next: (number | null)[]) => {
    setDescSlots(next);
    if (isOrderSequenceComplete(next, correctDescending)) {
      onChangeDescending(next.filter((v): v is number => typeof v === 'number'));
    } else {
      onChangeDescending([]);
    }
  };

  return (
    <div className="space-y-5" data-testid="number-order-drag-exercise">
      <SingleOrderTrack
        trackId="asc"
        direction="ascending"
        promptAr={promptAscAr}
        items={ascendingItems}
        expectedSequence={correctAscending}
        currentOrder={ascSlots}
        classroomTheme={classroomTheme}
        onOrderChange={handleAscChange}
        onPlacementError={onOrderError}
        onTrackComplete={onTrackComplete}
        onReset={() => {
          setAscSlots(correctAscending.map(() => null));
          onChangeAscending([]);
        }}
      />

      <SingleOrderTrack
        trackId="desc"
        direction="descending"
        promptAr={promptDescAr}
        items={descendingItems}
        expectedSequence={correctDescending}
        currentOrder={descSlots}
        classroomTheme={classroomTheme}
        onOrderChange={handleDescChange}
        onPlacementError={onOrderError}
        onTrackComplete={onTrackComplete}
        onReset={() => {
          setDescSlots(correctDescending.map(() => null));
          onChangeDescending([]);
        }}
      />
    </div>
  );
};
