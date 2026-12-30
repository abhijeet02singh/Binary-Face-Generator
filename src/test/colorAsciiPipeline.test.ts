/// <reference types="vitest/globals" />
import { describe, it, expect } from 'vitest';
import { normalizeColorAsciiSettings, planAsciiGrid } from '../engine/colorAsciiEngine';
import { ASCII_DENSITY_COLS, ASCII_QUALITY_SCALE } from '../engine/colorAsciiEngine';
import { measureFontMetrics } from '../utils/fontMetrics';
import { settingsForExportTier } from '../utils/asciiExport';
import { DEFAULT_COLOR_ASCII_SETTINGS } from '../types/colorAscii';
import type { ColorAsciiSettings } from '../types/colorAscii';

/* ── settings normalization ────────────────────────────────────────── */

describe('normalizeColorAsciiSettings', () => {
  it('returns defaults for an empty object', () => {
    const s = normalizeColorAsciiSettings({});
    expect(s.mode).toBe(DEFAULT_COLOR_ASCII_SETTINGS.mode);
    expect(s.charset).toBe(DEFAULT_COLOR_ASCII_SETTINGS.charset);
    expect(s.colorMode).toBe('original');
  });

  it('clamps numeric ranges safely', () => {
    const s = normalizeColorAsciiSettings({
      ...DEFAULT_COLOR_ASCII_SETTINGS,
      charSize: 100 as number,
      charSpacing: -5 as number,
      brightness: 999 as number,
      contrast: -999 as number,
      gamma: 99 as number,
      saturation: -20 as number,
      threshold: 500 as number,
    });
    expect(s.charSize).toBe(28);
    expect(s.charSpacing).toBe(0);
    expect(s.brightness).toBe(100);
    expect(s.contrast).toBe(-100);
    expect(s.gamma).toBe(3);
    expect(s.saturation).toBe(0);
    expect(s.threshold).toBe(255);
  });

  it('falls back to defaults for invalid enum values', () => {
    const s = normalizeColorAsciiSettings({
      ...DEFAULT_COLOR_ASCII_SETTINGS,
      mode: 'bogus' as never,
      quality: 'extreme' as never,
      density: 'mega' as never,
      colorMode: 'rainbow' as never,
    });
    expect(s.mode).toBe('brightness');
    expect(s.quality).toBe('high');
    expect(s.density).toBe('high');
    expect(s.colorMode).toBe('original');
  });

  it('extracts a single uniform character from multi-char strings', () => {
    const s = normalizeColorAsciiSettings({ ...DEFAULT_COLOR_ASCII_SETTINGS, uniformChar: '@#xyz' });
    expect(s.uniformChar).toBe('@');
  });

  it('falls back safely for empty uniform char', () => {
    const s = normalizeColorAsciiSettings({ ...DEFAULT_COLOR_ASCII_SETTINGS, uniformChar: '   ' });
    expect(s.uniformChar.length).toBe(1);
  });

  it('rejects unsafe colors', () => {
    const s = normalizeColorAsciiSettings({
      ...DEFAULT_COLOR_ASCII_SETTINGS,
      customColor: 'javascript:alert(1)' as never,
      bgColor: 'not-a-color' as never,
    });
    expect(s.customColor).toBe(DEFAULT_COLOR_ASCII_SETTINGS.customColor);
    expect(s.bgColor).toBe(DEFAULT_COLOR_ASCII_SETTINGS.bgColor);
  });

  it('keeps null column override but clamps numeric ones', () => {
    expect(normalizeColorAsciiSettings({ ...DEFAULT_COLOR_ASCII_SETTINGS, columnsOverride: null }).columnsOverride).toBeNull();
    expect(normalizeColorAsciiSettings({ ...DEFAULT_COLOR_ASCII_SETTINGS, columnsOverride: 5000 }).columnsOverride).toBe(600);
    expect(normalizeColorAsciiSettings({ ...DEFAULT_COLOR_ASCII_SETTINGS, columnsOverride: 2 }).columnsOverride).toBe(16);
  });
});

/* ── grid planning (aspect ratio) ──────────────────────────────────── */

describe('planAsciiGrid', () => {
  const base: ColorAsciiSettings = { ...DEFAULT_COLOR_ASCII_SETTINGS, charSpacing: 0 };

  it('produces the planned column count from density', () => {
    const plan = planAsciiGrid(1000, 1000, { ...base, density: 'high', quality: 'high', columnsOverride: null }, 6, 10);
    expect(plan.cols).toBe(ASCII_DENSITY_COLS.high * ASCII_QUALITY_SCALE.high);
  });

  it('scales columns with quality preset', () => {
    const preview = planAsciiGrid(1000, 1000, { ...base, quality: 'preview', columnsOverride: null }, 6, 10);
    const max = planAsciiGrid(1000, 1000, { ...base, quality: 'max', columnsOverride: null }, 6, 10);
    expect(max.cols).toBeGreaterThan(preview.cols);
  });

  it('columnsOverride takes precedence over density', () => {
    const plan = planAsciiGrid(1000, 1000, { ...base, columnsOverride: 80 }, 6, 10);
    expect(plan.cols).toBe(80);
  });

  it('preserves aspect ratio for landscape images', () => {
    // 1000x500 landscape: rows should be about half of cols (times cell ratio).
    const plan = planAsciiGrid(1000, 500, base, 6, 10);
    // cellWidth=6, cellHeight=10 -> rows = cols * 0.5 * 0.6 = 0.3 * cols
    expect(plan.rows).toBeCloseTo(plan.cols * 0.5 * (6 / 10), 0);
  });

  it('preserves aspect ratio for portrait images', () => {
    const plan = planAsciiGrid(500, 1000, base, 6, 10);
    expect(plan.rows).toBeCloseTo(plan.cols * 2 * (6 / 10), 0);
  });

  it('output dimensions equal cols x cellWidth, rows x cellHeight', () => {
    const plan = planAsciiGrid(800, 600, { ...base, charSpacing: 2 }, 6, 10);
    expect(plan.width).toBeCloseTo(plan.cols * (6 + 2), 0);
    expect(plan.height).toBeCloseTo(plan.rows * (10 + 1), 0);
  });

  it('enforces minimum grid dimensions', () => {
    const plan = planAsciiGrid(10, 10, base, 6, 10);
    expect(plan.cols).toBeGreaterThanOrEqual(16);
    expect(plan.rows).toBeGreaterThanOrEqual(8);
  });
});

/* ── font metrics ──────────────────────────────────────────────────── */

describe('measureFontMetrics', () => {
  it('returns cached results for the same family/size', () => {
    const a = measureFontMetrics('TestFont, monospace', 12, 'M@ ');
    const b = measureFontMetrics('TestFont, monospace', 12, 'M@ ');
    expect(a).toBe(b); // same object identity via cache
  });

  it('scales with font size', () => {
    const small = measureFontMetrics('OtherFont, monospace', 8, 'M');
    const large = measureFontMetrics('OtherFont, monospace', 24, 'M');
    expect(large.advanceWidth).toBeGreaterThanOrEqual(small.advanceWidth);
  });

  it('provides positive fallback metrics without a real canvas', () => {
    const m = measureFontMetrics('FallbackFont, monospace', 10, 'M');
    expect(m.advanceWidth).toBeGreaterThan(0);
    expect(m.ascent).toBeGreaterThan(0);
  });
});

/* ── export tiers ──────────────────────────────────────────────────── */

describe('settingsForExportTier', () => {
  it('standard tier keeps current settings', () => {
    const out = settingsForExportTier(DEFAULT_COLOR_ASCII_SETTINGS, 'standard');
    expect(out).toEqual(DEFAULT_COLOR_ASCII_SETTINGS);
  });

  it('high tier forces high quality', () => {
    const out = settingsForExportTier({ ...DEFAULT_COLOR_ASCII_SETTINGS, quality: 'preview' }, 'high');
    expect(out.quality).toBe('high');
  });

  it('max tier forces ultra density and max quality', () => {
    const out = settingsForExportTier({ ...DEFAULT_COLOR_ASCII_SETTINGS, density: 'low', quality: 'preview' }, 'max');
    expect(out.density).toBe('ultra');
    expect(out.quality).toBe('max');
  });
});
