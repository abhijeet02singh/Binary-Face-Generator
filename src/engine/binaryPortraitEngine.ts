/**
 * Facade for the binary portrait pipeline. Orchestrates:
 *
 *   1. Font metric measurement  (exact cell sizing, no overlaps)
 *   2. Grid planning            (aspect-preserving rows/cols)
 *   3. Sampling                 (high-quality downscale -> luminance grid)
 *   4. Enhancement              (auto levels -> tone -> sharpen -> invert)
 *   5. Character mapping        (deterministic Bayer-dither selection)
 *   6. Canvas rendering         (glyph atlas, chunked + cancellable)
 *
 * Everything is deterministic: the same image + options always produce the
 * same portrait.
 */

import { planGrid, sampleGrid, enhanceGrid, sharpenGrid } from './imagePreprocessor';
import { mapToCharacters } from './binaryMapper';
import { renderGrid, MONO_FONT_STACK } from './binaryRenderer';
import { contrastFactor } from './contrast';
import type { PortraitOptions } from '../types';

export interface RenderResult {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  charCount: number;
  cols: number;
  rows: number;
}

export interface GenerateHooks {
  onProgress?: (fraction: number) => void; // 0..1
  shouldCancel?: () => boolean;
}

/** Advance width of a monospace glyph as a fraction of font size (JetBrains Mono = 0.6em). */
const MONO_ADVANCE_RATIO = 0.6;
/** Cell height as a fraction of font size: tight packing, just above the
 *  0.72em digit cap height so glyphs never collide vertically. */
const CELL_HEIGHT_RATIO = 0.82;

export async function generateBinaryPortrait(
  source: HTMLImageElement | HTMLCanvasElement,
  options: PortraitOptions,
  hooks: GenerateHooks = {},
): Promise<RenderResult> {
  const { onProgress, shouldCancel } = hooks;

  // Best effort: ensure the webfont is loaded so metrics + glyphs are correct.
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.load(`${options.charSize}px 'JetBrains Mono'`);
      await document.fonts.ready;
    } catch {
      // Font loading is progressive enhancement; fallback monospace is fine.
    }
  }
  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 1. Grid plan. Cell height uses a slightly tighter line height than the
  //    font's natural box so the portrait has no visible gaps between rows.
  const imgWidth = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const imgHeight = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (!imgWidth || !imgHeight) throw new Error('Image has no dimensions.');

  const cellWidth = Math.max(2, options.charSize * MONO_ADVANCE_RATIO + options.charSpacing);
  const cellHeight = Math.max(2, options.charSize * CELL_HEIGHT_RATIO + options.charSpacing * 0.5);

  const plan = planGrid(imgWidth, imgHeight, options.density, options.quality, cellWidth, cellHeight);

  onProgress?.(0.1);
  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 2. Sample + convert to luminance.
  const { luminance: grid, alpha } = sampleGrid(source, plan.cols, plan.rows);

  onProgress?.(0.25);
  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 3. Enhancement chain.
  enhanceGrid(grid, {
    brightness: options.brightness,
    contrast: options.contrast,
    gamma: 1,
  }, { autoLevels: true, isInverted: options.isInverted });
  sharpenGrid(grid, plan.cols, plan.rows, 0.6);

  onProgress?.(0.4);
  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 4. Character mapping. Contrast factor scales the dither spread so the
  //    two-tone gradient widens as the user raises contrast.
  const chars = options.useCustomChars && options.customChars.trim().length > 0
    ? options.customChars
    : '01';

  const ditherStrength = Math.max(0.3, Math.min(1.2, contrastFactor(options.contrast) * 0.55));

  const codes = mapToCharacters({
    luminance: grid,
    alpha,
    cols: plan.cols,
    rows: plan.rows,
    threshold: options.threshold,
    chars,
    ditherStrength,
  });

  onProgress?.(0.5);
  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 5. Render.
  const output = await renderGrid(
    {
      grid: codes,
      cols: plan.cols,
      rows: plan.rows,
      cellWidth,
      cellHeight,
      fontSizePx: options.charSize,
      fontFamily: MONO_FONT_STACK,
      charColor: options.charColor,
      bgColor: options.bgColor,
      opacity: options.opacity,
    },
    shouldCancel,
    (fraction) => onProgress?.(0.5 + fraction * 0.5),
  );

  return { ...output, cols: plan.cols, rows: plan.rows };
}
