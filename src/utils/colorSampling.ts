/**
 * RGB grid sampling for the Color ASCII engine.
 *
 * Downsampling the photograph into the character grid is done once with the
 * Canvas API's high-quality resampling; the result is a raw RGBA buffer that
 * all downstream stages (brightness selection, color rendering) read from.
 * RGB data is never converted to grayscale — grayscale-like values exist only
 * inside the separate selection-luminance computation.
 */

export interface ColorTriple {
  r: number;
  g: number;
  b: number;
}

export interface SampledColorGrid {
  /** RGBA bytes, row-major, length = cols * rows * 4. */
  rgba: Uint8ClampedArray;
  cols: number;
  rows: number;
}

/**
 * High-quality downsample of `source` into a cols x rows RGBA buffer.
 * Alpha is preserved so transparent source regions can be skipped.
 */
export function sampleColorGrid(
  source: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
): SampledColorGrid {
  const offscreen = document.createElement('canvas');
  offscreen.width = cols;
  offscreen.height = rows;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, cols, rows);

  return {
    rgba: ctx.getImageData(0, 0, cols, rows).data,
    cols,
    rows,
  };
}

/**
 * Zero-allocation pixel read: copies RGBA at `offset` into `out`.
 * Preferred inside pixel loops; `samplePixelColor` is the convenience form.
 */
export function samplePixelColorInto(
  rgba: Uint8ClampedArray,
  offset: number,
  out: ColorTriple,
): ColorTriple {
  out.r = rgba[offset];
  out.g = rgba[offset + 1];
  out.b = rgba[offset + 2];
  return out;
}

/** Convenience allocation form of `samplePixelColorInto` (tests / one-offs). */
export function samplePixelColor(rgba: Uint8ClampedArray, offset: number): ColorTriple {
  return {
    r: rgba[offset],
    g: rgba[offset + 1],
    b: rgba[offset + 2],
  };
}

/** Clamp a byte value safely into 0..255. */
export function clampByte(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

/**
 * Apply a saturation multiplier to a color, in place on the triple.
 * saturation 100 = neutral; 0 = pure luminance; >100 = intensified.
 * Operates ONLY on the color pipeline — never on selection brightness.
 */
export function applySaturation(color: ColorTriple, saturationPercent: number): void {
  if (saturationPercent === 100) return;
  const k = Math.max(0, Math.min(200, saturationPercent)) / 100;
  const lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  color.r = clampByte(lum + (color.r - lum) * k);
  color.g = clampByte(lum + (color.g - lum) * k);
  color.b = clampByte(lum + (color.b - lum) * k);
}

/** Format a triple as a canvas-ready `rgb()` CSS color string. */
export function rgbToCss({ r, g, b }: ColorTriple): string {
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}
