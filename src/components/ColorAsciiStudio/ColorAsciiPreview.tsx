/**
 * Color ASCII preview workspace: canvas display with zoom/pan, fit-to-screen,
 * before/after comparison, processing indicator, empty and error states.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ZoomIn, ZoomOut, Maximize, Columns2, FileImage, TriangleAlert, Type as TypeIcon,
} from 'lucide-react';
import type { UploadedImage } from '../../types';
import type { ColorAsciiRenderResult, ColorAsciiSettings } from '../../types/colorAscii';

interface ColorAsciiPreviewProps {
  uploaded: UploadedImage | null;
  result: ColorAsciiRenderResult | null;
  isProcessing: boolean;
  progress: number;
  engineError: string | null;
  settings: ColorAsciiSettings;
}

type ViewMode = 'portrait' | 'compare';

export const ColorAsciiPreview: React.FC<ColorAsciiPreviewProps> = ({
  uploaded, result, isProcessing, progress, engineError, settings,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [mode, setMode] = useState<ViewMode>('portrait');
  const containerRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [uploaded?.src]);

  const fitToScreen = useCallback(() => {
    const container = containerRef.current;
    if (!container || !result) return;
    const scale = Math.min(
      (container.clientWidth - 48) / result.width,
      (container.clientHeight - 48) / result.height,
      1.5,
    );
    setZoom(Math.max(0.05, scale));
    setPan({ x: 0, y: 0 });
  }, [result]);

  const zoomBy = useCallback((delta: number) => {
    setZoom((z) => Math.min(8, Math.max(0.05, z + delta)));
  }, []);

  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (zoom <= 1) return;
      (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      dragState.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y };
    },
    [zoom, pan],
  );

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragState.current) return;
    setPan({
      x: dragState.current.panX + (e.clientX - dragState.current.startX),
      y: dragState.current.panY + (e.clientY - dragState.current.startY),
    });
  }, []);

  const onPointerUp = useCallback(() => {
    dragState.current = null;
  }, []);

  const portraitUrl = useMemo(
    () => (result ? result.canvas.toDataURL('image/png') : null),
    [result],
  );

  return (
    <section className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-[#1e2230] bg-[#101218] shadow-lg lg:h-[calc(100vh-180px)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a1e29] bg-[#0d0f15] px-3 py-2">
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[#1e2230] bg-[#0a0b0e] p-0.5">
            <button
              onClick={() => setMode('portrait')}
              className={`rounded-md px-3 py-1 text-[11px] font-medium transition-colors ${
                mode === 'portrait' ? 'bg-[#00ff66] font-bold text-black' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ASCII Portrait
            </button>
            <button
              onClick={() => setMode('compare')}
              disabled={!uploaded || !result}
              className="flex items-center gap-1 rounded-md px-3 py-1 text-[11px] font-medium text-zinc-400 transition-colors hover:text-zinc-200 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Columns2 className="h-3.5 w-3.5" />
              Compare
            </button>
          </div>

          {result && (
            <span className="hidden rounded-md border border-[#1e2230] bg-[#0a0b0e] px-2 py-1 font-mono text-[11px] text-zinc-400 sm:inline">
              {result.charCount.toLocaleString()} chars
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-[#1e2230] bg-[#0a0b0e] p-0.5">
          <button
            onClick={() => zoomBy(-0.25)}
            disabled={!result}
            className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-[#1a1e29] hover:text-white disabled:opacity-40"
            title="Zoom out"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[46px] text-center font-mono text-[11px] text-[#00ff66]">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => zoomBy(0.25)}
            disabled={!result}
            className="rounded-md p-1.5 text-zinc-400 transition-colors hover:bg-[#1a1e29] hover:text-white disabled:opacity-40"
            title="Zoom in"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={fitToScreen}
            disabled={!result}
            className="ml-0.5 rounded-md border-l border-[#1e2230] p-1.5 pl-2 text-zinc-400 transition-colors hover:bg-[#1a1e29] hover:text-[#00ff66] disabled:opacity-40"
            title="Fit to screen"
          >
            <Maximize className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Stage */}
      <div
        ref={containerRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        className={`relative flex-1 overflow-hidden bg-[#08090d] ${
          zoom > 1 ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
      >
        {/* Empty state */}
        {!uploaded && (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#1e2230] bg-[#0d0f15]">
              <FileImage className="h-7 w-7 text-zinc-600" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-300">No photo loaded</h3>
              <p className="mx-auto mt-1 max-w-xs text-[12px] leading-relaxed text-zinc-500">
                Upload a photograph to transform every pixel into a character — full-color ASCII
                portraits rendered locally in your browser.
              </p>
            </div>
            <div className="select-none font-mono text-[11px] tracking-wider text-zinc-700">
              <span className="text-rose-500">H</span>
              <span className="text-amber-500">e</span>
              <span className="text-emerald-500">l</span>
              <span className="text-sky-500">l</span>
              <span className="text-violet-500">o</span>
              <span className="text-zinc-600"> · RGB</span>
            </div>
          </div>
        )}

        {/* Error state */}
        {uploaded && engineError && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
            <TriangleAlert className="h-8 w-8 text-amber-400" />
            <h3 className="text-sm font-semibold text-zinc-200">Rendering failed</h3>
            <p className="max-w-sm text-[12px] text-zinc-500">{engineError}</p>
          </div>
        )}

        {/* Portrait */}
        {uploaded && !engineError && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            {mode === 'portrait' ? (
              portraitUrl ? (
                <img
                  src={portraitUrl}
                  alt="Color ASCII portrait"
                  draggable={false}
                  className="max-h-full max-w-full rounded-md shadow-[0_0_60px_rgba(0,0,0,0.8)]"
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    imageRendering: zoom > 2 ? 'pixelated' : 'auto',
                  }}
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-zinc-600">
                  <TypeIcon className="h-6 w-6 animate-pulse" />
                  <span className="font-mono text-xs">initializing color matrix…</span>
                </div>
              )
            ) : (
              <AsciiCompare uploaded={uploaded} result={result} />
            )}
          </div>
        )}

        {/* Processing overlay */}
        {isProcessing && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#08090d]/70 backdrop-blur-[2px]">
            <div className="relative h-12 w-12">
              <div className="absolute inset-0 rounded-full border-2 border-[#00ff66]/15" />
              <div className="absolute inset-0 animate-spin rounded-full border-2 border-transparent border-t-[#00ff66]" />
              <div className="absolute inset-0 flex items-center justify-center font-mono text-[9px] text-[#00ff66]">
                {Math.round(progress * 100)}%
              </div>
            </div>
            <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#00ff66]">
              rendering color matrix
            </p>
          </div>
        )}

        {/* Info chip */}
        {result && (
          <div className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-md border border-[#1e2230] bg-[#0a0b0e]/85 px-2.5 py-1 font-mono text-[10px] text-zinc-500">
            {result.width} × {result.height} px · {result.cols} × {result.rows} grid
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between border-t border-[#1a1e29] bg-[#0d0f15] px-3 py-1.5 text-[10px] text-zinc-600">
        <span>Zoom in to inspect individual colored characters.</span>
        <span className="font-mono">
          {settings.mode === 'brightness' ? 'brightness ramp' : `uniform "${settings.uniformChar}"`}
        </span>
      </div>
    </section>
  );
};

/* ── before/after slider ─────────────────────────────────────────────── */

function AsciiCompare({
  uploaded, result,
}: {
  uploaded: UploadedImage;
  result: ColorAsciiRenderResult | null;
}) {
  const [position, setPosition] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  const moveTo = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPosition(Math.min(100, Math.max(0, pct)));
  };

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
      <div className="absolute inset-0 flex items-center justify-center bg-[#0d0f15] p-3">
        <img src={uploaded.src} alt="Original photograph" draggable={false} className="max-h-full max-w-full object-contain" />
      </div>

      {binaryUrl && (
        <div
          className="absolute inset-0 flex items-center justify-center bg-[#08090d] p-3"
          style={{ clipPath: `inset(0 0 0 ${position}%)` }}
        >
          <img src={binaryUrl} alt="Color ASCII portrait" draggable={false} className="max-h-full max-w-full object-contain" />
        </div>
      )}

      <span className="pointer-events-none absolute left-2.5 top-2.5 rounded border border-[#2a2f40] bg-black/70 px-2 py-0.5 font-mono text-[10px] text-zinc-300 backdrop-blur">
        ORIGINAL
      </span>
      <span className="pointer-events-none absolute right-2.5 top-2.5 rounded border border-[#00ff66]/40 bg-black/70 px-2 py-0.5 font-mono text-[10px] text-[#00ff66] backdrop-blur">
        COLOR ASCII
      </span>

      <div
        className="pointer-events-none absolute inset-y-0 z-10 w-px bg-[#00ff66] shadow-[0_0_12px_rgba(0,255,102,0.8)]"
        style={{ left: `${position}%` }}
      >
        <div className="absolute left-1/2 top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-[#00ff66] bg-[#0a0b0e]">
          <Columns2 className="h-3.5 w-3.5 text-[#00ff66]" />
        </div>
      </div>
    </div>
  );
}
