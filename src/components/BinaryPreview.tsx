/**
 * Main preview workspace: binary portrait canvas display with zoom / pan,
 * before-after comparison, processing progress, empty and error states.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ZoomIn, ZoomOut, Maximize, Columns2, ImageOff, TriangleAlert, FileImage,
} from 'lucide-react';
import { ComparisonView } from './ComparisonView';
import type { UploadedImage, PortraitOptions } from '../types';
import type { RenderResult } from '../engine/binaryPortraitEngine';

interface BinaryPreviewProps {
  uploaded: UploadedImage | null;
  result: RenderResult | null;
  isProcessing: boolean;
  progress: number;
  engineError: string | null;
  options: PortraitOptions;
}

type ViewMode = 'portrait' | 'compare';

export const BinaryPreview: React.FC<BinaryPreviewProps> = ({
  uploaded,
  result,
  isProcessing,
  progress,
  engineError,
  options,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [mode, setMode] = useState<ViewMode>('portrait');
  const containerRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);

  // Fit-to-screen on new results: scale the output canvas to the container.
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
    setZoom(Math.max(0.1, scale));
    setPan({ x: 0, y: 0 });
  }, [result]);

  const zoomBy = useCallback((delta: number) => {
    setZoom((z) => Math.min(8, Math.max(0.1, z + delta)));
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

  const dimsLabel = result ? `${result.width} × ${result.height} px` : null;
  const gridLabel = result ? `${result.cols} × ${result.rows} cells · ${result.charCount.toLocaleString()} glyphs` : null;

  return (
    <section className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-[#1e2230] bg-[#101218] shadow-lg lg:h-[calc(100vh-92px)]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1a1e29] bg-[#0d0f15] px-3 py-2">
        <div className="flex items-center gap-2">
          {/* Mode toggle */}
          <div className="flex rounded-lg border border-[#1e2230] bg-[#0a0b0e] p-0.5">
            <button
              onClick={() => setMode('portrait')}
              className={`rounded-md px-3 py-1 text-[11px] font-medium transition-colors ${
                mode === 'portrait' ? 'bg-[#00ff66] font-bold text-black' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Binary Portrait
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

          {result && mode === 'portrait' && (
            <span className="hidden rounded-md border border-[#1e2230] bg-[#0a0b0e] px-2 py-1 font-mono text-[11px] text-zinc-400 sm:inline">
              {result.charCount.toLocaleString()} chars
            </span>
          )}
        </div>

        {/* Zoom cluster */}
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

      {/* Canvas stage */}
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
                Upload a portrait photograph to reconstruct it as a dense portrait of binary
                characters — everything renders locally in your browser.
              </p>
            </div>
            <div className="mt-1 select-none font-mono text-[11px] leading-relaxed text-zinc-700">
              01001000 01100101 01101100 01101100 01101111
            </div>
          </div>
        )}

        {/* Engine error */}
        {uploaded && engineError && (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center">
            <TriangleAlert className="h-8 w-8 text-amber-400" />
            <h3 className="text-sm font-semibold text-zinc-200">Rendering failed</h3>
            <p className="max-w-sm text-[12px] text-zinc-500">{engineError}</p>
          </div>
        )}

        {/* Portrait stage */}
        {uploaded && !engineError && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            {mode === 'portrait' ? (
              portraitUrl ? (
                <img
                  src={portraitUrl}
                  alt="Binary portrait rendering"
                  draggable={false}
                  className="max-h-full max-w-full rounded-md shadow-[0_0_60px_rgba(0,0,0,0.8)]"
                  style={{
                    transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                    imageRendering: zoom > 2 ? 'pixelated' : 'auto',
                  }}
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-zinc-600">
                  <span className="font-mono text-xs">initializing render matrix…</span>
                </div>
              )
            ) : (
              <ComparisonView uploaded={uploaded} result={result} />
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
              rendering binary matrix
            </p>
          </div>
        )}

        {/* Info chip */}
        {result && (
          <div className="pointer-events-none absolute bottom-2.5 right-2.5 rounded-md border border-[#1e2230] bg-[#0a0b0e]/85 px-2.5 py-1 font-mono text-[10px] text-zinc-500">
            {dimsLabel} · {gridLabel}
          </div>
        )}
      </div>

      {/* Footer hint */}
      <div className="flex items-center justify-between border-t border-[#1a1e29] bg-[#0d0f15] px-3 py-1.5 text-[10px] text-zinc-600">
        <span>Zoom in to inspect individual characters — every glyph is a 0 or a 1.</span>
        {options.isInverted && (
          <span className="flex items-center gap-1 text-amber-400/80">
            <ImageOff className="h-3 w-3" /> inverted mode
          </span>
        )}
      </div>
    </section>
  );
};
