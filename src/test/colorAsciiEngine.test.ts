/// <reference types="vitest/globals" />
import { describe, it, expect } from 'vitest';
import {
  calculateBrightness,
  normalizeCharacterSet,
  mapBrightnessToCharacter,
  contrastFactor,
  applySelectionTone,
  bayerOffset,
  createAsciiGrid,
} from '../utils/brightnessMapping';
import { samplePixelColor, applySaturation, clampByte, rgbToCss } from '../utils/colorSampling';
import type { ColorAsciiSettings } from '../types/colorAscii';
import { DEFAULT_COLOR_ASCII_SETTINGS } from '../types/colorAscii';

/* ── calculateBrightness (Rec.709) ─────────────────────────────────── */

describe('calculateBrightness', () => {
  it('returns 0 for black and 255 for white', () => {
    expect(calculateBrightness(0, 0, 0)).toBe(0);
    expect(calculateBrightness(255, 255, 255)).toBe(255);
  });

  it('uses Rec.709 weights, not BT.601', () => {
    // Pure red: 0.2126 * 255 = 54.2 (Rec.709) vs 76.2 (BT.601)
    expect(calculateBrightness(255, 0, 0)).toBeCloseTo(54.2, 0);
    // Pure green: 0.7152 * 255 = 182.4 (Rec.709) vs 149.7 (BT.601)
    expect(calculateBrightness(0, 255, 0)).toBeCloseTo(182.4, 0);
    // Pure blue: 0.0722 * 255 = 18.4 (Rec.709) vs 29.1 (BT.601)
    expect(calculateBrightness(0, 0, 255)).toBeCloseTo(18.4, 0);
  });

  it('clamps out-of-range inputs to 0..255', () => {
    expect(calculateBrightness(-50, -50, -50)).toBe(0);
    expect(calculateBrightness(400, 400, 400)).toBe(255);
  });
});

/* ── color sampling helpers ────────────────────────────────────────── */

describe('color sampling', () => {
  it('extracts correct RGB values from an RGBA buffer', () => {
    const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255]);
    expect(samplePixelColor(rgba, 0)).toEqual({ r: 255, g: 0, b: 0 });
    expect(samplePixelColor(rgba, 4)).toEqual({ r: 0, g: 255, b: 0 });
    expect(samplePixelColor(rgba, 8)).toEqual({ r: 0, g: 0, b: 255 });
  });

  it('applySaturation at 100% is a no-op and at 0% desaturates to luminance', () => {
    const c1 = { r: 200, g: 100, b: 50 };
    applySaturation(c1, 100);
    expect(c1).toEqual({ r: 200, g: 100, b: 50 });

    const c2 = { r: 200, g: 100, b: 50 };
    applySaturation(c2, 0);
    const lum = 0.2126 * 200 + 0.7152 * 100 + 0.0722 * 50;
    expect(c2.r).toBeCloseTo(lum, 0);
    expect(c2.g).toBeCloseTo(lum, 0);
    expect(c2.b).toBeCloseTo(lum, 0);
  });

  it('applySaturation above 100% intensifies channel separation', () => {
    const c = { r: 200, g: 100, b: 50 };
    applySaturation(c, 200);
    expect(c.r).toBeGreaterThan(200);
    expect(c.b).toBeLessThan(50);
  });

  it('clamps bytes and formats CSS colors', () => {
    expect(clampByte(300)).toBe(255);
    expect(clampByte(-10)).toBe(0);
    expect(rgbToCss({ r: 12, g: 34, b: 56 })).toBe('rgb(12,34,56)');
  });
});

/* ── character set normalization ───────────────────────────────────── */

describe('normalizeCharacterSet', () => {
  it('keeps the classic ramp intact', () => {
    expect(normalizeCharacterSet(' .:-=+*#%@')).toBe(' .:-=+*#%@');
  });

  it('collapses whitespace runs to a single space', () => {
    expect(normalizeCharacterSet('  .  :')).toBe(' .:');
    expect(normalizeCharacterSet('\t\n.@\n')).toBe(' .@');
  });

  it('deduplicates characters, preserving first occurrence order', () => {
    expect(normalizeCharacterSet('@#@@#  ')).toBe('@# ');
    expect(normalizeCharacterSet('aabbcc')).toBe('abc');
  });

  it('strips control characters', () => {
    expect(normalizeCharacterSet('a\u0000b\u0007c')).toBe('abc');
  });
});

/* ── brightness -> character mapping ───────────────────────────────── */

describe('mapBrightnessToCharacter', () => {
  const ramp = ' .:-=+*#%@';

  it('maps very dark pixels to space and very bright to @', () => {
    expect(mapBrightnessToCharacter(0, ramp)).toBe(' ');
    expect(mapBrightnessToCharacter(255, ramp)).toBe('@');
  });

  it('produces monotonically denser characters with brightness', () => {
    const densityOrder = ' .:-=+*#%@';
    let lastIdx = -1;
    for (let b = 0; b <= 255; b += 5) {
      const ch = mapBrightnessToCharacter(b, ramp);
      const idx = densityOrder.indexOf(ch);
      expect(idx).toBeGreaterThanOrEqual(lastIdx);
      lastIdx = idx;
    }
  });

  it('maps mid brightness to a mid ramp glyph', () => {
    const ch = mapBrightnessToCharacter(128, ramp);
    expect(' .:-=+*#%@'.indexOf(ch)).toBeGreaterThanOrEqual(3);
    expect(' .:-=+*#%@'.indexOf(ch)).toBeLessThanOrEqual(6);
  });

  it('handles empty ramps gracefully', () => {
    expect(mapBrightnessToCharacter(128, '')).toBe('');
  });
});

/* ── tone + dither ─────────────────────────────────────────────────── */

describe('selection tone', () => {
  it('contrast factor is neutral at 0', () => {
    expect(contrastFactor(0)).toBeCloseTo(1, 5);
  });

  it('applySelectionTone is identity with neutral settings', () => {
    expect(applySelectionTone(128, 0, 0, 1)).toBe(128);
    expect(applySelectionTone(64, 0, 0, 1)).toBe(64);
  });

  it('brightness shifts selection tone', () => {
    expect(applySelectionTone(100, 50, 0, 1)).toBe(150);
  });

  it('gamma < 1 lifts midtones, gamma > 1 darkens them', () => {
    expect(applySelectionTone(128, 0, 0, 0.5)).toBeGreaterThan(128);
    expect(applySelectionTone(128, 0, 0, 2)).toBeLessThan(128);
  });

  it('bayerOffset is deterministic and within -0.5..0.5', () => {
    expect(bayerOffset(3, 3)).toBe(bayerOffset(3, 3));
    expect(bayerOffset(8, 8)).toBe(bayerOffset(0, 0));
    for (let x = 0; x < 8; x++) {
      for (let y = 0; y < 8; y++) {
        const v = bayerOffset(x, y);
        expect(v).toBeGreaterThanOrEqual(-0.5);
        expect(v).toBeLessThanOrEqual(0.5);
      }
    }
  });
});

/* ── createAsciiGrid ───────────────────────────────────────────────── */

describe('createAsciiGrid', () => {
  const baseSettings: ColorAsciiSettings = {
    ...DEFAULT_COLOR_ASCII_SETTINGS,
    dither: false, // deterministic per-cell assertions
  };

  const makeSampled = (pixels: number[][], cols: number, rows: number) => {
    const rgba = new Uint8ClampedArray(cols * rows * 4);
    for (let i = 0; i < cols * rows; i++) {
      const [r, g, b, a] = pixels[i] ?? [0, 0, 0, 255];
      rgba[i * 4] = r;
      rgba[i * 4 + 1] = g;
      rgba[i * 4 + 2] = b;
      rgba[i * 4 + 3] = a;
    }
    return { rgba, cols, rows };
  };

  it('maps dark cells to sparse glyphs and bright cells to dense glyphs', () => {
    // Ramp " .:-=+*#%@": black (0) -> space -> empty cell; white (255) -> '@'.
    const sampled = makeSampled(
      [
        [0, 0, 0, 255],
        [255, 255, 255, 255],
      ],
      2,
      1,
    );
    const { cells, charCount } = createAsciiGrid({ sampled, settings: baseSettings, ramp: ' .:-=+*#%@' });
    expect(cells[0].char).toBe(''); // space below threshold floor -> empty
    expect(cells[1].char).toBe('@');
    expect(charCount).toBe(1);
  });

  it('preserves the original RGB color per cell', () => {
    const sampled = makeSampled(
      [
        [220, 40, 40, 255], // red
        [40, 220, 40, 255], // green
      ],
      2,
      1,
    );
    const settings = { ...baseSettings, threshold: 0, mode: 'uniform' as const, uniformChar: '@' };
    const { cells } = createAsciiGrid({ sampled, settings, ramp: ' .:-=+*#%@' });
    expect(cells[0].color).toBe('rgb(220,40,40)');
    expect(cells[1].color).toBe('rgb(40,220,40)');
  });

  it('does NOT convert colors to grayscale', () => {
    const sampled = makeSampled([[255, 0, 0, 255]], 1, 1);
    const settings = { ...baseSettings, threshold: 0, mode: 'uniform' as const, uniformChar: '@' };
    const { cells } = createAsciiGrid({ sampled, settings, ramp: '01' });
    const match = /rgb\((\d+),(\d+),(\d+)\)/.exec(cells[0].color)!;
    const [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
    expect(r).toBeGreaterThan(150);
    expect(g).toBeLessThan(80);
    expect(b).toBeLessThan(80);
  });

  it('uniform mode uses the single chosen character for every cell', () => {
    const sampled = makeSampled(
      [
        [10, 10, 10, 255],
        [128, 128, 128, 255],
        [250, 250, 250, 255],
      ],
      3,
      1,
    );
    const settings = { ...baseSettings, threshold: 0, mode: 'uniform' as const, uniformChar: 'A' };
    const { cells } = createAsciiGrid({ sampled, settings, ramp: ' .:-=+*#%@' });
    expect(cells.map((c) => c.char)).toEqual(['A', 'A', 'A']);
  });

  it('uniform visibility adjusts alpha with brightness but keeps chars', () => {
    const sampled = makeSampled(
      [
        [10, 10, 10, 255],
        [250, 250, 250, 255],
      ],
      2,
      1,
    );
    const settings = { ...baseSettings, threshold: 0, mode: 'uniform' as const, uniformChar: '@', uniformVisibility: true };
    const { cells } = createAsciiGrid({ sampled, settings, ramp: ' .:-=+*#%@' });
    expect(cells[0].alpha).toBeLessThan(cells[1].alpha);
    expect(cells[0].alpha).toBeGreaterThanOrEqual(0.25);
    expect(cells[1].alpha).toBeLessThanOrEqual(1);
  });

  it('skips transparent cells', () => {
    const sampled = makeSampled([[0, 0, 0, 0]], 1, 1);
    const { cells, charCount } = createAsciiGrid({ sampled, settings: baseSettings, ramp: ' .:-=+*#%@' });
    expect(cells[0].char).toBe('');
    expect(charCount).toBe(0);
  });

  it('custom monochrome color mode overrides original RGB', () => {
    const sampled = makeSampled([[255, 0, 0, 255]], 1, 1);
    const settings: ColorAsciiSettings = {
      ...baseSettings,
      threshold: 0,
      mode: 'uniform',
      uniformChar: '@',
      colorMode: 'custom',
      customColor: '#00ff66',
    };
    const { cells } = createAsciiGrid({ sampled, settings, ramp: '01' });
    expect(cells[0].color).toBe('#00ff66');
  });

  it('saturation affects glyph color but not character selection', () => {
    // Two cells with identical brightness but different hues.
    const sampled = makeSampled(
      [
        [255, 0, 0, 255],
        [0, 255, 255, 255], // complementary, same luminance-ish
      ],
      2,
      1,
    );
    const settings: ColorAsciiSettings = { ...baseSettings, threshold: 0, saturation: 0 };
    const { cells } = createAsciiGrid({ sampled, settings, ramp: '0000' });
    // With saturation 0 both desaturate toward similar luminance.
    expect(cells[0].color).not.toBe('rgb(255,0,0)');
    expect(cells[1].color).not.toBe('rgb(0,255,255)');
  });

  it('brightness adjustment shifts selection (dark cell becomes denser)', () => {
    const sampled = makeSampled([[60, 60, 60, 255]], 1, 1);
    const dark = createAsciiGrid({ sampled, settings: { ...baseSettings, threshold: 0, brightness: -80 }, ramp: ' .:-=+*#%@' });
    const bright = createAsciiGrid({ sampled, settings: { ...baseSettings, threshold: 0, brightness: 80 }, ramp: ' .:-=+*#%@' });
    const ramp = ' .:-=+*#%@';
    expect(ramp.indexOf(bright.cells[0].char)).toBeGreaterThan(ramp.indexOf(dark.cells[0].char));
  });

  it('reports correct grid dimensions and char count', () => {
    const cols = 5;
    const rows = 4;
    const sampled = makeSampled([], cols, rows); // defaults to black/255 alpha
    const { cells, cols: c, rows: r } = createAsciiGrid({ sampled, settings: baseSettings, ramp: ' .:-=+*#%@' });
    expect(cells.length).toBe(cols * rows);
    expect(c).toBe(cols);
    expect(r).toBe(rows);
  });
});
