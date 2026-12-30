/**
 * Binary Portrait studio — the original screen, extracted verbatim from the
 * former App shell so the module can coexist with Color ASCII. All engine
 * wiring, controls, preview and export behavior is unchanged.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { UploadPanel } from './UploadPanel';
import { ControlPanel } from './ControlPanel';
import { BinaryPreview } from './BinaryPreview';
import { ExportPanel } from './ExportPanel';
import { useImageUpload } from '../hooks/useImageUpload';
import { useBinaryPortrait } from '../hooks/useBinaryPortrait';
import { PortraitOptions, DEFAULT_OPTIONS } from '../types';
import type { RenderResult } from '../engine/binaryPortraitEngine';
import { urlToImage } from '../utils/imageUtils';

export function BinaryStudio() {
  const { uploaded, error: uploadError, selectFile, selectBlob, clear: clearUpload } = useImageUpload();
  const [options, setOptions] = useState<PortraitOptions>(DEFAULT_OPTIONS);
  const [result, setResult] = useState<RenderResult | null>(null);
  const [progress, setProgress] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  // Decoded source image, kept out of render state to avoid re-render loops.
  const imageRef = useRef<HTMLImageElement | null>(null);

  const hooks = useBinaryPortrait({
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

  // Decode the uploaded file into an <img> and kick off the first render.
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
        hooks.generate(img, options);
      })
      .catch(() => {
        if (disposed) return;
        setEngineError('The uploaded image could not be decoded.');
        setIsProcessing(false);
      });
    return () => {
      disposed = true;
    };
    // Re-run only when the image identity changes; options are passed through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploaded?.src]);

  const handleOptionsChange = useCallback(
    (next: PortraitOptions) => {
      setOptions(next);
      if (imageRef.current) {
        setIsProcessing(true);
        hooks.generate(imageRef.current, next);
      }
    },
    [hooks],
  );

  const handleReset = useCallback(() => {
    setOptions(DEFAULT_OPTIONS);
    if (imageRef.current) {
      setIsProcessing(true);
      hooks.generate(imageRef.current, DEFAULT_OPTIONS);
    }
  }, [hooks]);

  return (
    <main className="mx-auto grid w-full max-w-[1800px] flex-1 grid-cols-1 gap-4 p-3 sm:p-4 lg:grid-cols-[360px_minmax(0,1fr)] xl:grid-cols-[400px_minmax(0,1fr)]">
      {/* Left control column */}
      <div className="flex min-w-0 flex-col gap-4">
        <UploadPanel
          uploaded={uploaded}
          error={uploadError}
          onSelectFile={selectFile}
          onSelectBlob={selectBlob}
          onClear={clearUpload}
        />
        <ControlPanel
          options={options}
          onChange={handleOptionsChange}
          onReset={handleReset}
          disabled={!uploaded}
        />
        <ExportPanel
          source={imageRef.current}
          options={options}
          baseName={uploaded?.name ?? 'binary-portrait'}
          disabled={!uploaded}
        />
      </div>

      {/* Preview workspace */}
      <BinaryPreview
        uploaded={uploaded}
        result={result}
        isProcessing={isProcessing}
        progress={progress}
        engineError={engineError}
        options={options}
      />
    </main>
  );
}
