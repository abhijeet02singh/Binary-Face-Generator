/**
 * Draggable before/after comparison: original photograph on the left,
 * binary portrait on the right, split by a draggable divider.
 */

import React, { useCallback, useRef, useState } from 'react';
import { Columns2 } from 'lucide-react';
import type { UploadedImage } from '../types';
import type { RenderResult } from '../engine/binaryPortraitEngine';

interface ComparisonViewProps {
  uploaded: UploadedImage;
  result: RenderResult | null;
}

export const ComparisonView: React.FC<ComparisonViewProps> = ({ uploaded, result }) => {
  const [position, setPosition] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const moveTo = useCallback((clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(100, Math.max(0, pct)));
  }, []);

  const binaryUrl = result ? result.canvas.toDataURL('image/png') : null;

  return (
    <div
      ref={containerRef}
      className="relative h-full max-h-[70vh] w-full select-none overflow-hidden rounded-md border border-[#1e2230]"
      onPointerDown={(e) => {
        dragging.current = true;
        moveTo(e.clientX);
      }}
      onPointerMove={(e) => dragging.current && moveTo(e.clientX)}
      onPointerUp={() => (dragging.current = false)}
      onPointerLeave={() => (dragging.current = false)}
    >
      {/* Original (base layer) */}
      <div className="absolute inset-0 flex items-center justify-center bg-[#0d0f15] p-3">
        <img
          src={uploaded.src}
          alt="Original photograph"
          draggable={false}
          className="max-h-full max-w-full object-contain"
        />
      </div>

      {/* Binary portrait (clipped overlay) */}
      {binaryUrl && (
        <div
          className="absolute inset-0 flex items-center justify-center bg-[#08090d] p-3"
          style={{ clipPath: `inset(0 0 0 ${position}%)` }}
        >
          <img
            src={binaryUrl}
            alt="Binary portrait"
            draggable={false}
            className="max-h-full max-w-full object-contain"
          />
        </div>
      )}

      {/* Labels */}
      <span className="pointer-events-none absolute left-2.5 top-2.5 rounded border border-[#2a2f40] bg-black/70 px-2 py-0.5 font-mono text-[10px] text-zinc-300 backdrop-blur">
        ORIGINAL
      </span>
      <span className="pointer-events-none absolute right-2.5 top-2.5 rounded border border-[#00ff66]/40 bg-black/70 px-2 py-0.5 font-mono text-[10px] text-[#00ff66] backdrop-blur">
        BINARY 01
      </span>

      {/* Divider */}
      <div
        className="pointer-events-none absolute inset-y-0 z-10 w-px bg-[#00ff66] shadow-[0_0_12px_rgba(0,255,102,0.8)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#00ff66] bg-[#0a0b0e]">
          <Columns2 />
        </div>
      </div>
    </div>
  );
};
