/**
 * Image preprocessing: dimension planning, high-quality downsampling into a
 * character grid, and luminance-grid enhancement (auto levels + unsharp mask).
 */

import { luminance } from './grayscale';
import { applyTone, invertLuminance, ToneOptions } from './contrast';
import type { DensityPreset, QualityPreset } from '../types';

/** Base character-column count for each density preset. */
export const DENSITY_COLS: Record<DensityPreset, number> = {
  low: 100,
  medium: 140,
  high: 190,
  ultra: 260,
};

/** Column multiplier for each quality preset. */
export const QUALITY_SCALE: Record<QualityPreset, number> = {
  preview: 0.7,
  high: 1,
  ultra: 1.5,
};

/** Aspect ratio of a monospace glyph cell (height / advance width). */
export const CELL_ASPECT = 1.28 / 0.6;

export interface GridPlan {
  cols: number;
  rows: number;
  /** Total output pixel dimensions, given the cell metrics. */
  width: number;
  height: number;
}

/** Plan the sampling grid + output size for an image at a given cell size. */
export function planGrid(
  imgWidth: number,
  imgHeight: number,
  density: DensityPreset,
  quality: QualityPreset,
  cellWidth: number,
  cellHeight: number,
): GridPlan {
  const aspect = imgHeight / imgWidth;
  const cols = Math.max(24, Math.round(DENSITY_COLS[density] * QUALITY_SCALE[quality]));
  // Characters are ~2.1x taller than wide, so vertical cell count is scaled
  // down to preserve the photograph's aspect ratio.
  const rows = Math.max(16, Math.round(cols * aspect * (cellWidth / cellHeight)));
  return {
    cols,
    rows,
    width: Math.round(cols * cellWidth),
    height: Math.round(rows * cellHeight),
  };
}

/** Downsample `source` into a cols x rows luminance grid + alpha coverage mask. */
export function sampleGrid(
  source: HTMLImageElement | HTMLCanvasElement,
  cols: number,
  rows: number,
): { luminance: Float32Array; alpha: Uint8Array } {
  const offscreen = document.createElement('canvas');
  offscreen.width = cols;
  offscreen.height = rows;
  const ctx = offscreen.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, cols, rows);

  const { data } = ctx.getImageData(0, 0, cols, rows);
  const count = cols * rows;
  const grid = new Float32Array(count);
  const alpha = new Uint8Array(count);

  for (let i = 0; i < count; i++) {
    const o = i * 4;
    grid[i] = luminance(data[o], data[o + 1], data[o + 2]);
    alpha[i] = data[o + 3];
  }
  return { luminance: grid, alpha };
}

/** Enhance the grid in place: auto levels -> tone -> optional inversion. */
export function enhanceGrid(
  grid: Float32Array,
  tone: ToneOptions,
  options: { autoLevels: boolean; isInverted: boolean },
): void {
  if (options.autoLevels) autoLevels(grid);
  applyTone(grid, tone);
  if (options.isInverted) invertLuminance(grid);
}

/**
 * Histogram normalization ("auto levels"): stretch the central 98% of the
 * luminance histogram to the full 0..255 range. Recovers flat, hazy photos so
 * facial features separate cleanly during character mapping.
 */
export function autoLevels(grid: Float32Array): void {
  if (grid.length === 0) return;

  const histogram = new Uint32Array(256);
  for (let i = 0; i < grid.length; i++) histogram[Math.min(255, Math.max(0, grid[i] | 0))]++;

  const clipTarget = grid.length * 0.01; // ignore the darkest/lightest 1%
  let lowBin = 0;
  let acc = 0;
  while (lowBin < 255 && acc < clipTarget) acc += histogram[lowBin++];
  let highBin = 255;
  acc = 0;
  while (highBin > 0 && acc < clipTarget) acc += histogram[highBin--];

  const low = grid.length ? Math.min(lowBin, highBin) : 0;
  const high = Math.max(lowBin, highBin);
  const range = high - low;
  if (range < 8) return; // already full-range (or flat) — no correction needed

  const scale = 255 / range;
  for (let i = 0; i < grid.length; i++) {
    grid[i] = Math.min(255, Math.max(0, (grid[i] - low) * scale));
  }
}

/**
 * Unsharp mask (3x3 box blur, amount-scaled) over the grid. Emphasises eyes,
 * lips, nostrils and hair edges at the sampling resolution.
 */
export function sharpenGrid(grid: Float32Array, cols: number, rows: number, amount: number): void {
  if (amount <= 0) return;
  const blurred = new Float32Array(grid.length);

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      let sum = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= rows) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= cols) continue;
          sum += grid[yy * cols + xx];
          n++;
        }
      }
      blurred[y * cols + x] = sum / n;
    }
  }

  for (let i = 0; i < grid.length; i++) {
    grid[i] = Math.min(255, Math.max(0, grid[i] + amount * (grid[i] - blurred[i])));
  }
}
