/**
 * Settings validation + clamping for the Color ASCII engine.
 *Kept separate from the pipeline so it can be unit tested in isolation.
 */

import type { ColorAsciiSettings, AsciiQuality, AsciiDensity, AsciiRenderMode, AsciiColorMode } from '../types/colorAscii';
import { DEFAULT_COLOR_ASCII_SETTINGS } from '../types/colorAscii';

const QUALITIES: AsciiQuality[] = ['preview', 'high', 'max'];
const DENSITIES: AsciiDensity[] = ['low', 'medium', 'high', 'ultra'];
const MODES: AsciiRenderMode[] = ['brightness', 'uniform'];
const COLOR_MODES: AsciiColorMode[] = ['original', 'custom'];

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || Number.isNaN(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}

function pick<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/** Hex-ish color guard: falls back to `fallback` for anything unsafe. */
function safeColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed) || /^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+/.test(trimmed)) return trimmed;
  return fallback;
}

/**
 * Produce a fully-valid settings object from possibly-partial user input.
 * Unknown fields fall back to defaults; numeric ranges are clamped.
 */
export function normalizeColorAsciiSettings(
  raw: Partial<ColorAsciiSettings> | ColorAsciiSettings,
): ColorAsciiSettings {
  const d = DEFAULT_COLOR_ASCII_SETTINGS;

  const charsetRaw = typeof raw.charset === 'string' && raw.charset.length > 0 ? raw.charset : d.charset;

  // Uniform glyph: single visible character (first of the string).
  const uniformRaw = typeof raw.uniformChar === 'string' ? raw.uniformChar : d.uniformChar;
  const uniformChar = [...uniformRaw.trim()][0] ?? d.uniformChar;
  const uniformCharSafe = uniformChar === '' ? d.uniformChar : uniformChar;

  const columnsRaw = raw.columnsOverride;
  const columnsOverride =
    columnsRaw === null || columnsRaw === undefined
      ? null
      : Math.max(16, Math.min(600, Math.round(columnsRaw)));

  return {
    mode: pick(raw.mode, MODES, d.mode),
    density: pick(raw.density, DENSITIES, d.density),
    quality: pick(raw.quality, QUALITIES, d.quality),
    columnsOverride,
    charSize: clampNumber(raw.charSize ?? d.charSize, 4, 28, d.charSize),
    charSpacing: clampNumber(raw.charSpacing ?? d.charSpacing, 0, 10, d.charSpacing),
    fontFamily:
      typeof raw.fontFamily === 'string' && raw.fontFamily.trim().length > 0
        ? raw.fontFamily
        : d.fontFamily,
    charset: charsetRaw,
    uniformChar: uniformCharSafe,
    uniformVisibility: raw.uniformVisibility ?? d.uniformVisibility,
    brightness: clampNumber(raw.brightness ?? d.brightness, -100, 100, d.brightness),
    contrast: clampNumber(raw.contrast ?? d.contrast, -100, 100, d.contrast),
    gamma: clampNumber(raw.gamma ?? d.gamma, 0.2, 3, d.gamma),
    shadowLift: clampNumber(raw.shadowLift ?? d.shadowLift, 0, 100, d.shadowLift),
    saturation: clampNumber(raw.saturation ?? d.saturation, 0, 200, d.saturation),
    colorMode: pick(raw.colorMode, COLOR_MODES, d.colorMode),
    customColor: safeColor(raw.customColor, d.customColor),
    bgColor: safeColor(raw.bgColor, d.bgColor),
    threshold: clampNumber(raw.threshold ?? d.threshold, 0, 255, d.threshold),
    dither: raw.dither ?? d.dither,
  };
}
