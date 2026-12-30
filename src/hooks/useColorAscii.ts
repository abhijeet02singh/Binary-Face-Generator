/**
 * Color ASCII generation orchestration: debounced, cancellable pipeline runs
 * with progress reporting. Mirrors useBinaryPortrait but targets the color
 * ASCII engine.
 */

import { useRef, useCallback, useEffect } from 'react';
import { generateColorAscii } from '../engine/colorAsciiEngine';
import type { ColorAsciiRenderResult, ColorAsciiSettings } from '../types/colorAscii';

export interface UseColorAsciiResult {
  /** Kick off a (debounced) generation run. */
  generate: (source: HTMLImageElement | null, settings: ColorAsciiSettings) => void;
  /** Run immediately without debounce (used for exports). */
  generateNow: (
    source: HTMLImageElement | null,
    settings: ColorAsciiSettings,
  ) => Promise<ColorAsciiRenderResult | null>;
  cancel: () => void;
}

interface Callbacks {
  onResult: (result: ColorAsciiRenderResult) => void;
  onProgress: (fraction: number) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

export function useColorAscii(callbacks: Callbacks): UseColorAsciiResult {
  const runIdRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const cancel = useCallback(() => {
    runIdRef.current += 1;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => cancel, [cancel]);

  const run = useCallback(async (source: HTMLImageElement | null, settings: ColorAsciiSettings) => {
    if (!source) return;
    const runId = ++runIdRef.current;
    callbacksRef.current.onProgress(0);

    try {
      const result = await generateColorAscii(source, settings, {
        onProgress: (fraction) => {
          if (runIdRef.current === runId) callbacksRef.current.onProgress(fraction);
        },
        shouldCancel: () => runIdRef.current !== runId,
      });
      if (runIdRef.current !== runId) return; // stale — discard
      callbacksRef.current.onResult(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      if (runIdRef.current !== runId) return;
      callbacksRef.current.onError(
        err instanceof Error ? err.message : 'Color ASCII rendering failed unexpectedly.',
      );
    } finally {
      if (runIdRef.current === runId) callbacksRef.current.onDone();
    }
  }, []);

  const generateNow = useCallback(
    async (source: HTMLImageElement | null, settings: ColorAsciiSettings) => {
      if (!source) return null;
      const runId = ++runIdRef.current;
      try {
        return await generateColorAscii(source, settings, {
          shouldCancel: () => runIdRef.current !== runId,
        });
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          callbacksRef.current.onError(
            err instanceof Error ? err.message : 'Color ASCII rendering failed unexpectedly.',
          );
        }
        return null;
      }
    },
    [],
  );

  const generate = useCallback(
    (source: HTMLImageElement | null, settings: ColorAsciiSettings) => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void run(source, settings);
      }, 120);
    },
    [run],
  );

  return { generate, generateNow, cancel };
}
