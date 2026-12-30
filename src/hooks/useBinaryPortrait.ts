/**
 * Portrait generation orchestration: debounced, cancellable pipeline calls
 * with progress reporting. Keeps the UI responsive while heavy renders run.
 */

import { useRef, useCallback, useEffect } from 'react';
import { generateBinaryPortrait, RenderResult } from '../engine/binaryPortraitEngine';
import type { PortraitOptions } from '../types';

export interface UseBinaryPortraitResult {
  /** Kick off a (debounced) generation run. */
  generate: (source: HTMLImageElement | null, options: PortraitOptions) => void;
  /** Run immediately without debounce (used for exports). */
  generateNow: (source: HTMLImageElement | null, options: PortraitOptions) => Promise<RenderResult | null>;
  cancel: () => void;
}

interface Callbacks {
  onResult: (result: RenderResult) => void;
  onProgress: (fraction: number) => void;
  onDone: () => void;
  onError: (message: string) => void;
}

export function useBinaryPortrait(callbacks: Callbacks): UseBinaryPortraitResult {
  // Latest-run wins: each run has an id; stale runs stop themselves.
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

  const run = useCallback(
    async (source: HTMLImageElement | null, options: PortraitOptions) => {
      if (!source) return;
      const runId = ++runIdRef.current;
      callbacksRef.current.onProgress(0);

      try {
        const result = await generateBinaryPortrait(source, options, {
          onProgress: (fraction) => {
            if (runIdRef.current === runId) callbacksRef.current.onProgress(fraction);
          },
          shouldCancel: () => runIdRef.current !== runId,
        });
        if (runIdRef.current !== runId) return; // stale run — discard
        callbacksRef.current.onResult(result);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (runIdRef.current !== runId) return;
        callbacksRef.current.onError(
          err instanceof Error ? err.message : 'Portrait rendering failed unexpectedly.',
        );
      } finally {
        if (runIdRef.current === runId) callbacksRef.current.onDone();
      }
    },
    [],
  );

  const generateNow = useCallback(
    async (source: HTMLImageElement | null, options: PortraitOptions) => {
      if (!source) return null;
      const runId = ++runIdRef.current;
      try {
        return await generateBinaryPortrait(source, options, {
          shouldCancel: () => runIdRef.current !== runId,
        });
      } catch (err) {
        if (!(err instanceof DOMException && err.name === 'AbortError')) {
          callbacksRef.current.onError(
            err instanceof Error ? err.message : 'Portrait rendering failed unexpectedly.',
          );
        }
        return null;
      }
    },
    [],
  );

  const generate = useCallback(
    (source: HTMLImageElement | null, options: PortraitOptions) => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      // Small debounce batches slider drags into one pipeline run.
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void run(source, options);
      }, 120);
    },
    [run],
  );

  return { generate, generateNow, cancel };
}
