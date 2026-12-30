/**
 * Grayscale conversion helpers.
 *
 * The studio samples the photograph into a small grid of cells and converts
 * every cell to a single weighted luminance value using the ITU-R BT.601
 * formula, which matches human brightness perception:
 *
 *   Y = 0.299 R + 0.587 G + 0.114 B
 */

/** Convert an RGB triple to perceived luminance (0..255). */
export function luminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/** Clamp a value into the 0..255 byte range. */
export function clamp255(value: number): number {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}

/** Clamp a value into the 0..1 range. */
export function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Parse a hex color string (#rgb or #rrggbb) into RGB channels. */
export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace(/^#/, '').trim();
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return {
      r: parseInt(clean[0] + clean[0], 16),
      g: parseInt(clean[1] + clean[1], 16),
      b: parseInt(clean[2] + clean[2], 16),
    };
  }
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return {
      r: parseInt(clean.slice(0, 2), 16),
      g: parseInt(clean.slice(2, 4), 16),
      b: parseInt(clean.slice(4, 6), 16),
    };
  }
  return { r: 0, g: 0, b: 0 };
}

/** Perceived luminance of a hex color string (0..255). Falls back to black. */
export function luminanceFromHex(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  return luminance(r, g, b);
}
