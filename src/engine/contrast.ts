/**
 * Tone enhancement pipeline for the sampled luminance grid.
 *
 * Order of operations (applied in `applyTone`, in place):
 *   1. Brightness  — additive shift.
 *   2. Contrast    — multiplicative expansion around mid grey (128).
 *   3. Gamma       — perceptual midtone shaping (gamma < 1 lifts shadows).
 *
 * All functions are pure math over Float32 grids so they can be unit tested
 * without a canvas implementation.
 */

import { clamp255 } from './grayscale';

export interface ToneOptions {
  /** Additive brightness shift, -100..100. */
  brightness: number;
  /** Contrast expansion around 128, -100..100. */
  contrast: number;
  /** Gamma exponent; 1 = neutral, < 1 brightens midtones, > 1 darkens. */
  gamma: number;
}

/**
 * Classic contrast factor: 1 at 0, ~2.27 at +100, ~0.44 at -100.
 * Formula: (259 * (c + 255)) / (255 * (259 - c)) with c scaled to -255..255.
 */
export function contrastFactor(contrast: number): number {
  const c = (Math.max(-100, Math.min(100, contrast)) / 100) * 255;
  return (259 * (c + 255)) / (255 * (259 - c));
}

/** Apply gamma correction to a single 0..255 value. */
export function applyGamma(value: number, gamma: number): number {
  if (gamma === 1) return value;
  return clamp255(255 * Math.pow(Math.max(0, value) / 255, gamma));
}

/** Apply brightness/contrast/gamma to every cell of the grid, in place. */
export function applyTone(luminance: Float32Array, options: ToneOptions): void {
  const { brightness, contrast, gamma } = options;
  const factor = contrastFactor(contrast);

  for (let i = 0; i < luminance.length; i++) {
    let v = luminance[i];

    // 1. Brightness shift.
    v += brightness;

    // 2. Contrast expansion around mid grey.
    v = factor * (v - 128) + 128;

    // 3. Gamma shaping.
    v = applyGamma(v, gamma);

    luminance[i] = clamp255(v);
  }
}

/** Photographic negative: flip every value, in place. */
export function invertLuminance(luminance: Float32Array): void {
  for (let i = 0; i < luminance.length; i++) {
    luminance[i] = 255 - luminance[i];
  }
}
