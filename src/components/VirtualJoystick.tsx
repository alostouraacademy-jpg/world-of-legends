import React, { useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';

interface VirtualJoystickProps {
  onMove: (x: number, y: number) => void;
}

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onMove }) => {
  const baseRef = useRef<HTMLDivElement>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const activePointerId = useRef<number | null>(null);
  const maxRadius = 38;

  const updateFromClient = (clientX: number, clientY: number) => {
    const el = baseRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    onMove(dx / maxRadius, dy / maxRadius);
  };

  const reset = () => {
    activePointerId.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onMove(0, 0);
  };

  return (
    <div className="flex items-center gap-2 sm:gap-3 touch-none-control">
      {/* Smooth analog touch pad */}
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          activePointerId.current = e.pointerId;
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (activePointerId.current === e.pointerId) {
            updateFromClient(e.clientX, e.clientY);
          }
        }}
        onPointerUp={reset}
        onPointerCancel={reset}
        aria-label="عصا التحكم بالحركة"
        className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-slate-900/75 border-2 border-white/30 flex items-center justify-center shadow-lg cursor-grab active:cursor-grabbing"
      >
        <div
          style={{
            transform: `translate(${knobOffset.x}px, ${knobOffset.y}px)`,
          }}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-amber-400 border-2 border-white shadow-md pointer-events-none"
        />
      </div>

      {/* Clear D-pad buttons for mobile tap accessibility */}
      <div className="grid grid-cols-3 gap-1 w-24 sm:hidden">
        <div />
        <button
          type="button"
          aria-label="تحرك للأمام"
          onPointerDown={() => onMove(0, -1)}
          onPointerUp={() => onMove(0, 0)}
          onPointerLeave={() => onMove(0, 0)}
          className="h-9 rounded-lg bg-slate-900/80 text-white border border-white/25 flex items-center justify-center active:bg-amber-500"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
        <div />
        <button
          type="button"
          aria-label="تحرك لليسار"
          onPointerDown={() => onMove(-1, 0)}
          onPointerUp={() => onMove(0, 0)}
          onPointerLeave={() => onMove(0, 0)}
          className="h-9 rounded-lg bg-slate-900/80 text-white border border-white/25 flex items-center justify-center active:bg-amber-500"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="تحرك للخلف"
          onPointerDown={() => onMove(0, 1)}
          onPointerUp={() => onMove(0, 0)}
          onPointerLeave={() => onMove(0, 0)}
          className="h-9 rounded-lg bg-slate-900/80 text-white border border-white/25 flex items-center justify-center active:bg-amber-500"
        >
          <ArrowDown className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="تحرك لليمين"
          onPointerDown={() => onMove(1, 0)}
          onPointerUp={() => onMove(0, 0)}
          onPointerLeave={() => onMove(0, 0)}
          className="h-9 rounded-lg bg-slate-900/80 text-white border border-white/25 flex items-center justify-center active:bg-amber-500"
        >
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
