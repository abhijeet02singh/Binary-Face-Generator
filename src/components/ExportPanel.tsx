/**
 * Export panel: PNG download at current settings and a maxed-out
 * high-resolution render. Uses the full-resolution canvas (never a
 * scaled-down preview screenshot). Includes Get Link action for
 * the Share & Embed feature, delegated to the shared GetLinkDialog
 * (src/features/sharing/GetLinkDialog.tsx) — the single dialog
 * implementation for both studios.
 */

import React, { useState, useCallback } from 'react';
import { Check, Loader2, Sparkles, Download, TriangleAlert, Link } from 'lucide-react';
import { useBinaryPortrait } from '../hooks/useBinaryPortrait';
import { downloadCanvasAsPng, canvasToPngBlob } from '../utils/exportUtils';
import { GetLinkDialog } from '../features/sharing/GetLinkDialog';
import type { PortraitOptions } from '../types';

interface ExportPanelProps {
  source: HTMLImageElement | null;
  options: PortraitOptions;
  baseName: string;
  disabled: boolean;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({
  source, options, baseName, disabled,
}) => {
  const [busy, setBusy] = useState<'standard' | 'highres' | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [getLinkOpen, setGetLinkOpen] = useState(false);

  // Independent pipeline instance so exports never fight the live preview run.
  const { generateNow } = useBinaryPortrait({
    onResult: () => {},
    onProgress: () => {},
    onDone: () => {},
    onError: (message) => {
      setError(message);
      setBusy(null);
    },
  });

  const runExport = async (highRes: boolean) => {
    if (!source || busy) return;
    setBusy(highRes ? 'highres' : 'standard');
    setError(null);
    setSuccess(null);
    try {
      const exportOptions: PortraitOptions = highRes
        ? { ...options, density: 'ultra', quality: 'ultra' }
        : { ...options, quality: 'high' };
      const result = await generateNow(source, exportOptions);
      if (!result) throw new Error('Rendering failed.');
      const { fileName, width, height } = downloadCanvasAsPng(
        result.canvas,
        baseName,
        highRes ? '-binary-hires' : '-binary',
      );
      setSuccess(`${fileName} · ${width}×${height}`);
      window.setTimeout(() => setSuccess(null), 4000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    } finally {
      setBusy(null);
    }
  };

  /**
   * Capture the FINAL generated artwork as a PNG Blob at current settings.
   * Re-renders through the same export pipeline — never the source photo.
   * The shared dialog validates the Blob (signature + IHDR) before upload.
   */
  const getPngBlob = useCallback(async (): Promise<Blob | null> => {
    if (!source) return null;
    const result = await generateNow(source, options);
    if (!result) return null;
    return canvasToPngBlob(result.canvas);
  }, [source, options, generateNow]);

  return (
    <>
      {/* Shared Share & Embed dialog (binary mode) */}
      <GetLinkDialog
        isOpen={getLinkOpen}
        onClose={() => setGetLinkOpen(false)}
        artworkMode="binary"
        hasSourceImage={!!source}
        getPngBlob={getPngBlob}
        renderSettings={options}
      />

      {/* Export panel UI */}
      <section className="rounded-xl border border-[#1e2230] bg-[#101218] shadow-lg">
        <header className="flex items-center justify-between px-4 pt-3.5 pb-2">
          <h2 className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
            <Download className="h-3.5 w-3.5 text-[#00ff66]" />
            Export
          </h2>
          {success && (
            <span className="flex items-center gap-1 rounded border border-[#00ff66]/30 bg-[#00ff66]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#00ff66]">
              <Check className="h-3 w-3" /> saved
            </span>
          )}
        </header>

        <div className="flex flex-col gap-2.5 px-4 pb-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              onClick={() => void runExport(false)}
              disabled={disabled || busy !== null}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-[#2a2f40] bg-[#161922] px-3 py-2.5 text-[12px] font-medium text-zinc-200 transition-colors hover:border-[#00ff66]/50 hover:bg-[#1a1e29] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy === 'standard' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#00ff66]" />
              ) : (
                <Download className="h-3.5 w-3.5 text-[#00ff66]" />
              )}
              PNG
            </button>
            <button
              onClick={() => void runExport(true)}
              disabled={disabled || busy !== null}
              className="flex items-center justify-center gap-1.5 rounded-lg bg-[#00ff66] px-3 py-2.5 text-[12px] font-bold text-black shadow-[0_0_20px_rgba(0,255,102,0.18)] transition-colors hover:bg-[#00e65c] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy === 'highres' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              High-res
            </button>
          </div>

          <p className="text-center text-[10px] leading-relaxed text-zinc-600">
            {busy === 'highres'
              ? 'Rendering maximum-density matrix…'
              : 'High-res re-renders at Ultra density before downloading.'}
          </p>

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
