/**
 * ColorAsciiStudio — full workspace for the Color ASCII Portrait Generator.
 * "Transform every pixel into a character."
 *
 * Layout: left control sidebar, center preview, right info rail (xl+).
 * Reuses the shared upload panel, design system and export utilities.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Activity } from 'lucide-react';
import { UploadPanel } from '../UploadPanel';
import { ColorAsciiControls } from './ColorAsciiControls';
import { ColorAsciiPreview } from './ColorAsciiPreview';
import { ColorAsciiExport } from './ColorAsciiExport';
import { useImageUpload } from '../../hooks/useImageUpload';
import { useColorAscii } from '../../hooks/useColorAscii';
import {
  ColorAsciiSettings,
  DEFAULT_COLOR_ASCII_SETTINGS,
  ColorAsciiRenderResult,
} from '../../types/colorAscii';
import { urlToImage } from '../../utils/imageUtils';

export const ColorAsciiStudio: React.FC = () => {
  const { uploaded, error: uploadError, selectFile, selectBlob, clear: clearUpload } = useImageUpload();
  const [settings, setSettings] = useState<ColorAsciiSettings>(DEFAULT_COLOR_ASCII_SETTINGS);
  const [result, setResult] = useState<ColorAsciiRenderResult | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  const imageRef = useRef<HTMLImageElement | null>(null);

  const hooks = useColorAscii({
    onResult: (r) => {
      setResult(r);
      setEngineError(null);
    },
    onProgress: setProgress,
    onDone: () => setIsProcessing(false),
    onError: (message) => {
      setEngineError(message);
      setIsProcessing(false);
    },
  });

  // Decode the uploaded image, then kick off the first render.
  useEffect(() => {
    if (!uploaded) {
      imageRef.current = null;
      hooks.cancel();
      setResult(null);
      setIsProcessing(false);
      setEngineError(null);
      return;
    }
    let disposed = false;
    setIsProcessing(true);
    setEngineError(null);
    urlToImage(uploaded.src)
      .then((img) => {
        if (disposed) return;
        imageRef.current = img;
        hooks.generate(img, settings);
      })
      .catch(() => {
        if (disposed) return;
        setEngineError('The uploaded image could not be decoded.');
        setIsProcessing(false);
      });
    return () => {
      disposed = true;
    };
    // Re-run only when the image identity changes; settings flow through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploaded?.src]);

  const handleSettingsChange = useCallback(
    (next: ColorAsciiSettings) => {
      setSettings(next);
      if (imageRef.current) {
        setIsProcessing(true);
        hooks.generate(imageRef.current, next);
      }
    },
    [hooks],
  );

  const handleResetSettings = useCallback(() => {
    setSettings(DEFAULT_COLOR_ASCII_SETTINGS);
    if (imageRef.current) {
      setIsProcessing(true);
      hooks.generate(imageRef.current, DEFAULT_COLOR_ASCII_SETTINGS);
    }
  }, [hooks]);

  return (
    <div className="grid flex-1 gap-4 p-3 sm:p-4 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[360px_minmax(0,1fr)_260px]">
      {/* ── Left sidebar ─────────────────────────────────────── */}
      <div className="flex min-w-0 flex-col gap-4">
        <UploadPanel
          uploaded={uploaded}
          error={uploadError}
          onSelectFile={selectFile}
          onSelectBlob={selectBlob}
          onClear={clearUpload}
        />
        <ColorAsciiControls
          settings={settings}
          onChange={handleSettingsChange}
          onResetAll={handleResetSettings}
          disabled={!uploaded}
        />
        <ColorAsciiExport
          source={imageRef.current}
          settings={settings}
          baseName={uploaded?.name ?? 'binaryface'}
          disabled={!uploaded}
          onReset={handleResetSettings}
          outputDimensions={result ? { width: result.width, height: result.height } : null}
        />
      </div>

      {/* ── Center preview ───────────────────────────────────── */}
      <ColorAsciiPreview
        uploaded={uploaded}
        result={result}
        isProcessing={isProcessing}
        progress={progress}
        engineError={engineError}
        settings={settings}
      />

      {/* ── Right info rail (xl+) ────────────────────────────── */}
      <aside className="hidden min-w-0 flex-col gap-4 xl:flex">
        <section className="rounded-xl border border-[#1e2230] bg-[#101218] shadow-lg">
          <header className="flex items-center gap-2 px-4 pt-3.5 pb-2">
            <Activity className="h-3.5 w-3.5 text-[#00ff66]" />
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
              Rendering info
            </h2>
          </header>
          <dl className="flex flex-col gap-2 px-4 pb-4 text-[11px]">
            <InfoRow label="Mode" value={settings.mode === 'brightness' ? 'Brightness ASCII' : `Uniform "${settings.uniformChar}"`} />
            <InfoRow
              label="Glyph color"
              value={settings.colorMode === 'original' ? 'Original RGB' : settings.customColor}
            />
            <InfoRow label="Charset" value={settings.mode === 'brightness' ? `${settings.charset.length} glyphs` : 'Single glyph'} />
            <InfoRow label="Density" value={settings.columnsOverride ? `${settings.columnsOverride} cols` : settings.density} />
            <InfoRow label="Quality" value={settings.quality} />
            <InfoRow
              label="Grid"
              value={result ? `${result.cols} × ${result.rows}` : '—'}
            />
            <InfoRow label="Characters" value={result ? result.charCount.toLocaleString() : '—'} />
            <InfoRow
              label="Output"
              value={result ? `${result.width} × ${result.height} px` : '—'}
            />
          </dl>
        </section>

        <section className="rounded-xl border border-[#1e2230] bg-[#101218] p-4 shadow-lg">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">Tips</h3>
          <ul className="mt-2 flex flex-col gap-1.5 text-[11px] leading-relaxed text-zinc-500">
            <li>• Raise shadow lift for better visibility in dark regions (hair, eyes, clothing).</li>
            <li>• Lower contrast to prevent shadow crushing; raise brightness to lift all tones.</li>
            <li>• Raise saturation for punchier RGB glyphs.</li>
            <li>• Uniform mode + visibility gives Duotone-style portraits.</li>
            <li>• Max-quality export re-renders at Ultra density.</li>
            <li>• Dark backgrounds suit bright photos; try white bg for dark shots.</li>
          </ul>
        </section>
      </aside>
    </div>
  );
};

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <dt className="text-zinc-500">{label}</dt>
      <dd className="truncate font-mono text-zinc-300" title={value}>
        {value}
      </dd>
    </div>
  );
}
