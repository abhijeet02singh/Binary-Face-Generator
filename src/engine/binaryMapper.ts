/**
 * Binary character mapping.
 *
 * Continuous-tone luminance must be represented with a tiny glyph pool while
 * keeping the portrait recognizable, so selection uses 8x8 ordered (Bayer)
 * dithering: a deterministic, intensity-driven technique that trades spatial
 * resolution for tonal depth — the same principle as newspaper halftones.
 *
 * No `Math.random()` is used anywhere: every cell's glyph is a pure function
 * of its sampled intensity and its grid position, so re-renders are stable.
 *
 * Tonal convention: glyph "1" is visually heavier (more ink) and represents
 * DARK regions; glyph "0" is lighter and represents BRIGHT regions. For
 * multi-character pools, the pool is ordered lightest → heaviest ink, so dark
 * source cells pick glyphs from the end of the pool.
 */

import { clamp01 } from './grayscale';

/** 8x8 Bayer threshold matrix, normalized to -0.5..0.5. */
const BAYER_SIZE = 8;
const BAYER_MATRIX: number[][] = buildBayerMatrix();

function buildBayerMatrix(): number[][] {
  // Standard recursive Bayer construction.
  let matrix: number[][] = [[0]];
  for (let size = 1; size < BAYER_SIZE; size *= 2) {
    const next: number[][] = Array.from({ length: size * 2 }, () => new Array(size * 2).fill(0));
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = matrix[y][x] * 4;
        next[y][x] = v;
        next[y][x + size] = v + 2;
        next[y + size][x] = v + 3;
        next[y + size][x + size] = v + 1;
      }
    }
    matrix = next;
  }
  // Normalize to -0.5..0.5 (centered dither offset).
  const total = BAYER_SIZE * BAYER_SIZE;
  return matrix.map((row) => row.map((v) => v / total - 0.5));
}

/** Deterministic dither offset for a grid position (-0.5..0.5). */
export function bayerOffset(x: number, y: number): number {
  return BAYER_MATRIX[y % BAYER_SIZE][x % BAYER_SIZE];
}

export interface MappingOptions {
  /** Cell intensities, 0 (black) .. 255 (white). */
  luminance: Float32Array;
  /** Per-cell alpha coverage; 0 = fully transparent (skipped). */
  alpha: Uint8Array;
  cols: number;
  rows: number;
  /** Cells below this intensity render nothing, letting the background show. */
  threshold: number;
  /** Glyph pool ordered lightest → heaviest ink; dark regions pick glyphs
   *  from the pool's end ("01" keeps the pure binary look). */
  chars: string;
  /** 0..1 — strength of the ordered-dither tonal spread. */
  ditherStrength: number;
}

/**
 * Map the luminance grid to glyphs. Returns per-cell character codes with 0
 * meaning "empty cell" (background shows through).
 */
export function mapToCharacters(options: MappingOptions): Uint16Array {
  const { luminance, alpha, cols, rows, threshold, chars, ditherStrength } = options;
  const out = new Uint16Array(cols * rows);
  const poolLength = chars.length;
  if (poolLength === 0) return out;

  const thresholdNorm = Math.min(1, Math.max(0, threshold / 255));

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (alpha[i] < 24) continue; // transparent source pixel

      // 0 = darkest, 1 = brightest.
      const intensity = clamp01(luminance[i] / 255);
      if (intensity < thresholdNorm) continue; // below the visibility floor

      // Dithered tone: perturb intensity with the Bayer offset.
      const dithered = intensity + bayerOffset(x, y) * ditherStrength;

      // Darkness drives glyph choice: dark -> heavy "1", bright -> light "0".
      const darkness = clamp01(1 - dithered);
      const index = Math.min(poolLength - 1, Math.floor(darkness * poolLength));
      out[i] = chars.charCodeAt(index);
    }
  }
  return out;
}
