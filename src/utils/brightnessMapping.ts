/**
 * Brightness calculation and character mapping for the Color ASCII engine.
 *
 * Selection luminance uses Rec.709 perceived weights:
 *   Y = 0.2126 R + 0.7152 G + 0.0722 B
 *
 * All functions are pure and allocation-free where practical so they can be
 * unit tested without a canvas and used inside pixel loops.
 */

import type { AsciiCell, ColorAsciiSettings } from '../types/colorAscii';
import { samplePixelColorInto, applySaturation, rgbToCss, clampByte } from './colorSampling';
import type { SampledColorGrid } from './colorSampling';

/** Rec.709 perceived luminance of an RGB triple, clamped and rounded to 0..255. */
export function calculateBrightness(r: number, g: number, b: number): number {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return Math.round(clampByte(y));
}

/** Classic contrast factor around mid grey, ~1.0 at neutral. */
export function contrastFactor(contrastPercent: number): number {
  const c = (Math.max(-100, Math.min(100, contrastPercent)) / 100) * 255;
  return (259 * (c + 255)) / (255 * (259 - c));
}

/** Selection tone: brightness shift -> contrast -> gamma, 0..255 out. */
export function applySelectionTone(
  y: number,
  brightness: number,
  contrast: number,
  gamma: number,
): number {
  let v = y + brightness;
  v = contrastFactor(contrast) * (v - 128) + 128;
  if (gamma !== 1) v = 255 * Math.pow(Math.max(0, v) / 255, gamma);
  return clampByte(v);
}

/**
 * Apply a perceptually-balanced tonal curve with optional shadow lift.
 * Lifts shadows (Y < 64) without crushing midtones/highlights.
 * Uses a perceptually-weighted curve: aggressive lift for deep shadows,
 * tapering off toward highlights to preserve tonal balance.
 */
export function applyTonalCurve(
  y: number,
  gamma: number = 1,
  shadowLift: number = 0, // 0..100
  outputGamma: number = 1,
): number {
  // Apply input gamma (inverse) to linearize sRGB-like perception
  let v = 255 * Math.pow(Math.max(0, y) / 255, gamma);
  
  if (shadowLift > 0) {
    const lift = shadowLift / 100;
    const t = Math.max(0, Math.min(1, v / 255));
    
    // Shadow-focused lift curve:
    // L(y) = (1 - exp(-k*t)) where k controls the "aggressiveness"
    // This gives: 0 at t=0, gradual rise, ~63% max at t=1/k
    // For k=3: liftAmount=0 at t=0, ~0.94 at t=0.5, 1 at t=1
    // This provides stronger shadow lift than smoothstep3 while keeping
    // highlights intact.
    const k = 3;
    const liftAmount = 1 - Math.exp(-k * t);
    
    v = v + liftAmount * lift * 64;
  }
  
  // Apply output gamma (optional display curve adjustment)
  if (outputGamma !== 1 && v > 0) {
    v = 255 * Math.pow(v / 255, outputGamma);
  }
  
  return clampByte(v);
}

/**
 * Normalize a user charset into a clean, deduplicated ramp ordered
 * lightest -> heaviest ink (space-first). Light cells pick glyphs from the
 * START of the ramp, dense/bright cells from the END, matching the
 * conventional ASCII art ramp " .:-=+*#%@".
 */
export function normalizeCharacterSet(charset: string): string {
  // Collapse whitespace runs to a single space, drop control characters.
  const cleaned = charset.replace(/\s+/g, ' ');
  const seen = new Set<string>();
  let out = '';
  for (const ch of cleaned) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) continue; // control chars
    if (!seen.has(ch)) {
      seen.add(ch);
      out += ch;
    }
  }
  return out;
}

/**
 * Map a 0..255 selection brightness to a glyph from the ramp.
 * The ramp is ordered lightest -> heaviest, so LOW brightness maps to
 * ramp[0] (e.g. space) and HIGH brightness maps to the final glyph (e.g. '@').
 */
export function mapBrightnessToCharacter(brightness: number, ramp: string): string {
  if (ramp.length === 0) return '';
  const t = Math.max(0, Math.min(1, brightness / 255));
  const index = Math.min(ramp.length - 1, Math.floor(t * ramp.length));
  return ramp[index];
}

/** 8x8 Bayer matrix normalized to -0.5..0.5 (ordered dithering). */
const BAYER_SIZE = 8;
const BAYER: number[][] = (() => {
  let m: number[][] = [[0]];
  for (let size = 1; size < BAYER_SIZE; size *= 2) {
    const next: number[][] = Array.from({ length: size * 2 }, () => new Array(size * 2).fill(0));
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = m[y][x] * 4;
        next[y][x] = v;
        next[y][x + size] = v + 2;
        next[y + size][x] = v + 3;
        next[y + size][x + size] = v + 1;
      }
    }
    m = next;
  }
  const total = BAYER_SIZE * BAYER_SIZE;
  return m.map((row) => row.map((v) => v / total - 0.5));
})();

/** Deterministic dither offset for a grid position (-0.5..0.5). */
export function bayerOffset(x: number, y: number): number {
  return BAYER[y % BAYER_SIZE][x % BAYER_SIZE];
}

export interface CreateAsciiGridInput {
  sampled: SampledColorGrid;
  settings: ColorAsciiSettings;
  /** Pre-normalized lightest->heaviest ramp (mode 'brightness'). */
  ramp: string;
}

export interface AsciiGridData {
  cells: AsciiCell[];
  cols: number;
  rows: number;
  charCount: number;
}

/**
 * Build the full ASCII grid: per cell, compute selection brightness, choose a
 * glyph (brightness ramp or uniform char), resolve its RGB color, and apply
 * the visibility floor + uniform-visibility alpha.
 *
 * Allocates exactly one AsciiCell per cell — no per-pixel allocations beyond
 * a single reused color triple.
 */
export function createAsciiGrid({ sampled, settings, ramp }: CreateAsciiGridInput): AsciiGridData {
  const { rgba, cols, rows } = sampled;
  const count = cols * rows;
  const cells: AsciiCell[] = new Array(count);

  const {
    mode,
    uniformChar,
    uniformVisibility,
    brightness,
    contrast,
    gamma,
    shadowLift,
    saturation,
    colorMode,
    customColor,
    threshold,
    dither,
  } = settings;

  const color = { r: 0, g: 0, b: 0 };
  const thresholdNorm = Math.max(0, Math.min(1, threshold / 255));
  const hasRamp = ramp.length > 0;
  let charCount = 0;

  for (let i = 0; i < count; i++) {
    const o = i * 4;

    // Transparent source pixel -> background.
    if (rgba[o + 3] < 24) {
      cells[i] = { char: '', color: '', alpha: 0 };
      continue;
    }

    samplePixelColorInto(rgba, o, color);

    // 1. Base brightness (Rec.709) + tonal curve with shadow lift.
    const yRaw = calculateBrightness(color.r, color.g, color.b);
    const yToned = applySelectionTone(yRaw, brightness, contrast, gamma);
    // Apply shadow lift: smooth S-curve that lifts dark shadows without crushing highlights.
    const yLifted = applyTonalCurve(yToned, 1, shadowLift, 1);
    const yNorm = yLifted / 255;

    // 2. Glyph choice.
    let char: string;
    let alpha = 1;
    if (mode === 'uniform') {
      char = uniformChar;
      if (uniformVisibility) {
        // Map brightness to 0.25..1 opacity so shadows recede but never vanish.
        alpha = 0.25 + 0.75 * yNorm;
      }
    } else {
      const dithered = dither ? yNorm + bayerOffset(i % cols, (i / cols) | 0) * 0.9 : yNorm;
      char = hasRamp ? mapBrightnessToCharacter(Math.max(0, dithered) * 255, ramp) : '';
    }

    // 3. Visibility floor: below-threshold dark cells stay background.
    if (char === '' || char === ' ' || yNorm < thresholdNorm) {
      cells[i] = { char: '', color: '', alpha: 0 };
      continue;
    }

    // 4. Glyph color: original RGB (saturation-adjusted) or custom monochrome.
    let cssColor: string;
    if (colorMode === 'custom') {
      cssColor = customColor;
    } else {
      applySaturation(color, saturation);
      cssColor = rgbToCss(color);
    }

    cells[i] = { char, color: cssColor, alpha };
    charCount++;
  }

  return { cells, cols, rows, charCount };
}
