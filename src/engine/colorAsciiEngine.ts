/**
 * Color ASCII engine facade.
 *
 * Pipeline:
 *   1. Normalize settings (clamp ranges, resolve charset/uniform glyph).
 *   2. Plan the grid from REAL font metrics (advance width + line height),
 *      preserving the source aspect ratio.
 *   3. High-quality downsample to an RGBA cell grid.
 *   4. Build the ASCII grid (Rec.709 selection + RGB color preservation).
 *   5. Render via the chunked Canvas renderer.
 *
 * This engine is independent of the binary portrait engine: it keeps per-cell
 * RGB color, uses a lightest->heaviest ink ramp, and derives cell geometry
 * from measured font metrics instead of fixed monospace ratios.
 */

import { normalizeColorAsciiSettings } from './colorAsciiSettings';
import type {
  ColorAsciiSettings,
  ColorAsciiRenderResult,
  AsciiDensity,
  AsciiQuality,
} from '../types/colorAscii';
import { sampleColorGrid } from '../utils/colorSampling';
import { createAsciiGrid, normalizeCharacterSet } from '../utils/brightnessMapping';
import { measureFontMetrics } from '../utils/fontMetrics';
import { renderAsciiGrid } from '../renderers/colorAsciiRenderer';

export type { ColorAsciiRenderResult } from '../types/colorAscii';

export interface ColorAsciiGenerateHooks {
  onProgress?: (fraction: number) => void; // 0..1
  shouldCancel?: () => boolean;
}

/** Base column count per density preset (before quality scaling). */
export const ASCII_DENSITY_COLS: Record<AsciiDensity, number> = {
  low: 90,
  medium: 130,
  high: 180,
  ultra: 250,
};

/** Column multiplier per quality preset. */
export const ASCII_QUALITY_SCALE: Record<AsciiQuality, number> = {
  preview: 0.7,
  high: 1,
  max: 1.6,
};

/** Vertical cell pitch = font size x this ratio (typical terminal line height). */
const LINE_HEIGHT_RATIO = 1.0;

export interface GridPlanAscii {
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  width: number;
  height: number;
}

/**
 * Plan the character grid. Rows derive from the source aspect ratio and the
 * real glyph cell dimensions (advanceWidth x lineHeight), so faces are never
 * stretched or squashed regardless of font family.
 */
export function planAsciiGrid(
  imgWidth: number,
  imgHeight: number,
  settings: ColorAsciiSettings,
  advanceWidth: number,
  fontSizePx: number,
): GridPlanAscii {
  const cols = Math.max(
    16,
    Math.round(
      (settings.columnsOverride ?? ASCII_DENSITY_COLS[settings.density]) *
        ASCII_QUALITY_SCALE[settings.quality],
    ),
  );
  const cellWidth = Math.max(2, advanceWidth + settings.charSpacing);
  const cellHeight = Math.max(2, fontSizePx * LINE_HEIGHT_RATIO + settings.charSpacing * 0.5);

  const aspect = imgHeight / imgWidth;
  const rows = Math.max(8, Math.round(cols * aspect * (cellWidth / cellHeight)));

  return {
    cols,
    rows,
    cellWidth,
    cellHeight,
    width: Math.round(cols * cellWidth),
    height: Math.round(rows * cellHeight),
  };
}

/** Exposed for tests/UI: the settings object actually used by the pipeline. */
export { normalizeColorAsciiSettings };

/** Ensure the render font is ready (webfonts) before measuring metrics. */
async function ensureFontReady(fontFamily: string, fontSizePx: number): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;
  try {
    const primary = fontFamily.split(',')[0]?.trim().replace(/['"]/g, '');
    if (primary && primary !== 'monospace' && primary !== 'serif' && primary !== 'sans-serif') {
      await document.fonts.load(`${fontSizePx}px "${primary}"`);
    }
    await document.fonts.ready;
  } catch {
    // Progressive enhancement — fallback fonts render fine.
  }
}

/** Run the complete Color ASCII pipeline. */
export async function generateColorAscii(
  source: HTMLImageElement | HTMLCanvasElement,
  rawSettings: ColorAsciiSettings,
  hooks: ColorAsciiGenerateHooks = {},
): Promise<ColorAsciiRenderResult> {
  const { onProgress, shouldCancel } = hooks;
  const settings = normalizeColorAsciiSettings(rawSettings);

  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 1. Font readiness + metrics (cached per family/size).
  await ensureFontReady(settings.fontFamily, settings.charSize);
  const ramp = normalizeCharacterSet(settings.charset);
  const probeCharset = settings.mode === 'uniform' ? settings.uniformChar + ramp : ramp;
  const metrics = measureFontMetrics(settings.fontFamily, settings.charSize, probeCharset);

  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 2. Grid plan from source aspect + real metrics.
  const imgWidth = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const imgHeight = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (!imgWidth || !imgHeight) throw new Error('Image has no dimensions.');

  const plan = planAsciiGrid(imgWidth, imgHeight, settings, metrics.advanceWidth, settings.charSize);

  onProgress?.(0.1);
  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 3. RGBA cell sampling.
  const sampled = sampleColorGrid(source, plan.cols, plan.rows);

  onProgress?.(0.3);
  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 4. ASCII grid construction.
  const grid = createAsciiGrid({ sampled, settings, ramp });

  onProgress?.(0.45);
  if (shouldCancel?.()) throw new DOMException('Cancelled', 'AbortError');

  // 5. Canvas rendering.
  const output = await renderAsciiGrid(
    {
      grid,
      cellWidth: plan.cellWidth,
      cellHeight: plan.cellHeight,
      fontSizePx: settings.charSize,
      fontFamily: settings.fontFamily,
      bgColor: settings.bgColor,
    },
    shouldCancel,
    (fraction) => onProgress?.(0.45 + fraction * 0.55),
  );

  return {
    ...output,
    cols: plan.cols,
    rows: plan.rows,
    columns: plan.cols,
  };
}
