/// <reference types="vitest/globals" />
import { describe, it, expect } from 'vitest';
import {
  planGrid,
  sampleGrid,
  enhanceGrid,
  autoLevels,
  sharpenGrid,
  DENSITY_COLS,
  QUALITY_SCALE,
} from '../engine/imagePreprocessor';
import { luminance, clamp255, clamp01, luminanceFromHex, hexToRgb } from '../engine/grayscale';
import { contrastFactor, applyGamma, applyTone, invertLuminance } from '../engine/contrast';
import { mapToCharacters, bayerOffset } from '../engine/binaryMapper';
import { MONO_FONT_STACK } from '../engine/binaryRenderer';

/* ── grayscale ─────────────────────────────────────────────────────── */

describe('grayscale', () => {
  it('computes BT.601 weighted luminance', () => {
    expect(luminance(0, 0, 0)).toBeCloseTo(0);
    expect(luminance(255, 255, 255)).toBeCloseTo(255);
    expect(luminance(255, 0, 0)).toBeCloseTo(0.299 * 255);
    expect(luminance(0, 255, 0)).toBeCloseTo(0.587 * 255);
    expect(luminance(0, 0, 255)).toBeCloseTo(0.114 * 255);
  });

  it('clamps values to valid ranges', () => {
    expect(clamp255(-5)).toBe(0);
    expect(clamp255(300)).toBe(255);
    expect(clamp255(128)).toBe(128);
    expect(clamp01(-0.2)).toBe(0);
    expect(clamp01(1.4)).toBe(1);
    expect(clamp01(0.5)).toBe(0.5);
  });

  it('parses hex colors and computes their luminance', () => {
    expect(hexToRgb('#ffffff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(hexToRgb('#000000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(hexToRgb('#abc')).toEqual({ r: 170, g: 187, b: 204 });
    expect(hexToRgb('not-a-color')).toEqual({ r: 0, g: 0, b: 0 });
    expect(luminanceFromHex('#ffffff')).toBeCloseTo(255);
    expect(luminanceFromHex('#000000')).toBeCloseTo(0);
  });
});

/* ── contrast / tone ───────────────────────────────────────────────── */

describe('contrast', () => {
  it('contrast factor is neutral at 0 and expands with positive contrast', () => {
    expect(contrastFactor(0)).toBeCloseTo(1, 5);
    expect(contrastFactor(100)).toBeGreaterThan(2);
    expect(contrastFactor(-100)).toBeLessThan(1);
  });

  it('gamma correction is neutral at gamma = 1 and shapes midtones otherwise', () => {
    expect(applyGamma(128, 1)).toBe(128);
    expect(applyGamma(128, 0.5)).toBeGreaterThan(128);
    expect(applyGamma(128, 2)).toBeLessThan(128);
    expect(applyGamma(0, 0.5)).toBe(0);
    expect(applyGamma(255, 2)).toBe(255);
  });

  it('applyTone applies brightness, contrast and gamma in range', () => {
    const grid = new Float32Array([100, 150, 200]);
    applyTone(grid, { brightness: 10, contrast: 0, gamma: 1 });
    expect(grid[0]).toBeCloseTo(110);
    expect(grid[1]).toBeCloseTo(160);
    expect(grid[2]).toBeCloseTo(210);
  });

  it('invertLuminance flips every value', () => {
    const grid = new Float32Array([0, 64, 255]);
    invertLuminance(grid);
    expect(Array.from(grid)).toEqual([255, 191, 0]);
  });
});

/* ── image preprocessing ───────────────────────────────────────────── */

describe('imagePreprocessor', () => {
  it('plans grids that respect density and quality presets', () => {
    const low = planGrid(1000, 1000, 'low', 'high', 6, 8);
    const ultra = planGrid(1000, 1000, 'ultra', 'high', 6, 8);
    expect(low.cols).toBe(DENSITY_COLS.low * QUALITY_SCALE.high);
    expect(ultra.cols).toBeGreaterThan(low.cols * 2);

    const preview = planGrid(1000, 1000, 'high', 'preview', 6, 8);
    expect(preview.cols).toBeLessThan(planGrid(1000, 1000, 'high', 'high', 6, 8).cols);
  });

  it('plans rows that approximate the source aspect ratio', () => {
    // 1000x500 landscape -> rows/cols should reflect half height (adjusted
    // by the cell height/width ratio).
    const plan = planGrid(1000, 500, 'medium', 'high', 6, 9);
    const expected = plan.cols * 0.5 * (6 / 9);
    expect(plan.rows).toBeCloseTo(expected, 0);
  });

  it('autoLevels stretches a compressed histogram to full range', () => {
    const grid = new Float32Array(1000);
    for (let i = 0; i < grid.length; i++) grid[i] = 100 + (i % 56); // 100..155
    autoLevels(grid);
    let min = Infinity;
    let max = -Infinity;
    for (const v of grid) {
      min = Math.min(min, v);
      max = Math.max(max, v);
    }
    expect(min).toBeLessThanOrEqual(5);
    expect(max).toBeGreaterThanOrEqual(250);
  });

  it('enhanceGrid with inversion flips the tone', () => {
    const grid = new Float32Array([0, 128, 255]);
    enhanceGrid(grid, { brightness: 0, contrast: 0, gamma: 1 }, { autoLevels: false, isInverted: true });
    expect(grid[0]).toBeCloseTo(255);
    expect(grid[2]).toBeCloseTo(0);
  });

  it('sharpenGrid with amount 0 leaves the grid unchanged', () => {
    const grid = new Float32Array([10, 20, 30, 40]);
    const copy = new Float32Array(grid);
    sharpenGrid(grid, 2, 2, 0);
    expect(Array.from(grid)).toEqual(Array.from(copy));
  });

  // happy-dom / jsdom without the native `canvas` package return null 2D
  // contexts; run this test only where a real canvas implementation exists.
  const has2D =
    typeof document !== 'undefined' &&
    (() => {
      const c = document.createElement('canvas');
      return typeof c.getContext === 'function' && c.getContext('2d') !== null;
    })();

  it.skipIf(!has2D)('samples a canvas into a luminance grid with alpha coverage', () => {
    const canvas = document.createElement('canvas');
    canvas.width = 2;
    canvas.height = 2;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff'; // top-left
    ctx.fillRect(0, 0, 1, 1);
    ctx.fillStyle = '#000000'; // bottom-right
    ctx.fillRect(1, 1, 1, 1);

    const { luminance: grid, alpha } = sampleGrid(canvas, 2, 2);
    expect(grid.length).toBe(4);
    expect(alpha.length).toBe(4);
    expect(grid[0]).toBeCloseTo(255); // white cell
    expect(grid[3]).toBeCloseTo(0); // black cell
  });
});

/* ── binary mapping ────────────────────────────────────────────────── */

describe('binaryMapper', () => {
  it('bayerOffset is deterministic and centered', () => {
    expect(bayerOffset(0, 0)).toBe(bayerOffset(0, 0));
    expect(bayerOffset(8, 8)).toBe(bayerOffset(0, 0)); // tiles every 8 cells
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        const v = bayerOffset(x, y);
        expect(v).toBeGreaterThanOrEqual(-0.5);
        expect(v).toBeLessThanOrEqual(0.5);
      }
    }
  });

  it('maps dark cells to "1" and bright cells to "0"', () => {
    const grid = new Float32Array([0, 255, 0, 255]);
    const alpha = new Uint8Array([255, 255, 255, 255]);
    const codes = mapToCharacters({
      luminance: grid,
      alpha,
      cols: 2,
      rows: 2,
      threshold: 0,
      chars: '01',
      ditherStrength: 0,
    });
    // Dark (0) -> glyph "1" (charCode 49); bright (255) -> glyph "0" (charCode 48)
    expect(codes[0]).toBe(49);
    expect(codes[1]).toBe(48);
    expect(codes[2]).toBe(49);
    expect(codes[3]).toBe(48);
  });

  it('skips cells below the alpha and threshold cutoffs', () => {
    const grid = new Float32Array([0, 255, 128, 128]);
    const alpha = new Uint8Array([0, 255, 255, 255]);
    const codes = mapToCharacters({
      luminance: grid,
      alpha,
      cols: 2,
      rows: 2,
      threshold: 200, // only the 255 cell survives
      chars: '01',
      ditherStrength: 0,
    });
    expect(codes[0]).toBe(0); // transparent -> empty
    expect(codes[1]).not.toBe(0); // bright -> drawn
    expect(codes[2]).toBe(0); // below threshold -> empty
    expect(codes[3]).toBe(0); // below threshold -> empty
  });

  it('never uses randomness: identical inputs produce identical output', () => {
    const make = () =>
      mapToCharacters({
        luminance: new Float32Array([10, 50, 120, 200, 240, 30, 90, 180, 220]),
        alpha: new Uint8Array(9).fill(255),
        cols: 3,
        rows: 3,
        threshold: 0,
        chars: '01',
        ditherStrength: 1,
      });
    const a = make();
    const b = make();
    expect(Array.from(a)).toEqual(Array.from(b));
  });

  it('supports custom character pools ordered lightest to darkest ink', () => {
    const grid = new Float32Array([0, 255]);
    const alpha = new Uint8Array([255, 255]);
    const codes = mapToCharacters({
      luminance: grid,
      alpha,
      cols: 2,
      rows: 1,
      threshold: 0,
      chars: '.:#', // '.' = lightest ink, '#' = heaviest ink
      ditherStrength: 0,
    });
    // Dark source cell -> heaviest glyph (last in pool); bright -> lightest.
    expect(codes[0]).toBe('#'.charCodeAt(0));
    expect(codes[1]).toBe('.'.charCodeAt(0));
  });
});

/* ── renderer module surface ───────────────────────────────────────── */

describe('binaryRenderer', () => {
  it('exposes a monospace font stack ending in a generic family', () => {
    expect(MONO_FONT_STACK).toContain('monospace');
    expect(MONO_FONT_STACK).toContain('JetBrains Mono');
  });
});
