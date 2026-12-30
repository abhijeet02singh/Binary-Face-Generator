/**
 * Color ASCII export bar: three quality tiers (PNG / High-res / Max), reset,
 * and the current output dimensions readout. Renders the actual output canvas
 * at the requested resolution — never a preview screenshot.
 * Also provides a Get Link action to create a shareable link for this artwork.
 */

import React, { useState, useCallback } from 'react';
import { Download, Sparkles, Zap, Check, Loader2, TriangleAlert, RotateCcw, Link } from 'lucide-react';
import type { ColorAsciiSettings } from '../../types/colorAscii';
import { exportColorAsciiPng, ColorAsciiExportTier } from '../../utils/asciiExport';
import { generateColorAscii } from '../../engine/colorAsciiEngine';
import { canvasToPngBlob } from '../../utils/exportUtils';
import { GetLinkDialog } from '../../features/sharing/GetLinkDialog';

interface ColorAsciiExportProps {
  source: HTMLImageElement | null;
  settings: ColorAsciiSettings;
  baseName: string;
  disabled: boolean;
  onReset: () => void;
  outputDimensions: { width: number; height: number } | null;
}

export const ColorAsciiExport: React.FC<ColorAsciiExportProps> = ({
  source, settings, baseName, disabled, onReset, outputDimensions,
}) => {
  const [busy, setBusy] = useState<ColorAsciiExportTier | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [getLinkOpen, setGetLinkOpen] = useState(false);

  const runExport = async (tier: ColorAsciiExportTier) => {
    if (!source || busy) return;
    setBusy(tier);
    setError(null);
    setSuccess(null);
    try {
      const result = await exportColorAsciiPng(source, settings, baseName, tier);
      setSuccess(`${result.fileName} · ${result.width}×${result.height}`);
      window.setTimeout(() => setSuccess(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(null);
    }
  };

  const getPngBlob = useCallback(async (): Promise<Blob | null> => {
    if (!source) return null;
    const result = await generateColorAscii(source, settings);
    return canvasToPngBlob(result.canvas);
  }, [source, settings]);

  return (
    <>
      {/* Shared Share & Embed dialog (color-ascii mode) */}
      <GetLinkDialog
        isOpen={getLinkOpen}
        onClose={() => setGetLinkOpen(false)}
        artworkMode="color-ascii"
        hasSourceImage={!!source}
        getPngBlob={getPngBlob}
        renderSettings={settings}
      />

      {/* Export panel UI */}
      <section className="rounded-xl border border-[#1e2230] bg-[#101218] shadow-lg">
        <header className="flex items-center justify-between px-4 pt-3.5 pb-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">Export</h2>
          {success && (
            <span className="flex items-center gap-1 rounded border border-[#00ff66]/30 bg-[#00ff66]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#00ff66]">
              <Check className="h-3 w-3" /> saved
            </span>
          )}
        </header>

        <div className="flex flex-col gap-2.5 px-4 pb-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <button
              onClick={() => void runExport('standard')}
              disabled={disabled || busy !== null}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-[#2a2f40] bg-[#161922] px-3 py-2.5 text-[12px] font-medium text-zinc-200 transition-colors hover:border-[#00ff66]/50 hover:bg-[#1a1e29] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy === 'standard'
                ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00ff66]" />
                : <Download className="h-3.5 w-3.5 text-[#00ff66]" />}
              PNG
            </button>
            <button
              onClick={() => void runExport('high')}
              disabled={disabled || busy !== null}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-[#2a2f40] bg-[#161922] px-3 py-2.5 text-[12px] font-medium text-zinc-200 transition-colors hover:border-[#00ff66]/50 hover:bg-[#1a1e29] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy === 'high'
                ? <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00ff66]" />
                : <Sparkles className="h-3.5 w-3.5" />}
              High-res
            </button>
            <button
              onClick={() => void runExport('max')}
              disabled={disabled || busy !== null}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[#00ff66] px-3 py-2.5 text-[12px] font-bold text-black shadow-[0_0_20px_rgba(0,255,102,0.18)] transition-colors hover:bg-[#00e65c] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy === 'max'
                ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                : <Zap className="h-3.5 w-3.5" />}
              Max quality
            </button>
          </div>

          <p className="text-center text-[10px] leading-relaxed text-zinc-600">
            {busy
              ? busy === 'max'
                ? 'Rendering ultra-density matrix…'
                : 'Rendering full-resolution PNG…'
              : 'Max re-renders at Ultra density before downloading.'}
          </p>

          <div className="flex items-center justify-between text-[10px] text-zinc-600">
            <span>
              {busy
                ? busy === 'max'
                  ? 'Rendering ultra-density matrix…'
                  : 'Rendering full-resolution PNG…'
                : 'Max re-renders at Ultra density before downloading.'}
            </span>
            <span className="font-mono">
              {outputDimensions ? `${outputDimensions.width} × ${outputDimensions.height} px` : '—'}
            </span>
          </div>

          <button
            onClick={onReset}
            disabled={disabled}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[#2a2f40] bg-[#0d0f15] px-3 py-2 text-[11px] text-zinc-400 transition-colors hover:border-[#00ff66]/40 hover:text-[#00ff66] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" /> Reset settings
          </button>

          {error && (
            <p className="flex items-start gap-1.5 rounded-md border border-red-900/40 bg-red-950/20 px-2.5 py-2 text-[11px] text-red-300">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
            </p>
          )}

          {/* Get Link button */}
          <button
            onClick={() => setGetLinkOpen(true)}
            disabled={disabled || busy !== null}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-[#2a2f40] bg-[#161922] px-3 py-2.5 text-[12px] font-medium text-zinc-200 transition-colors hover:border-[#00ff66]/50 hover:bg-[#1a1e29] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Link className="h-3.5 w-3.5 text-[#00ff66]" /> Get Link
          </button>
        </div>
      </section>
    </>
  );
};