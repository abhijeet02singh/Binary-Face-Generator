/**
 * Type definitions for the Color ASCII Portrait Generator.
 *
 * The Color ASCII engine is intentionally independent from the binary
 * portrait engine: it preserves sampled RGB cell colors (rather than
 * discarding them), uses Rec.709 perceived luminance for character
 * selection, and resolves character-cell geometry from real font metrics.
 */

/** Character-selection strategy. */
export type AsciiRenderMode =
  /** Glyph chosen per cell from a brightness ramp (default). */
  | 'brightness'
  /** One user-chosen glyph in every cell, colored from the source. */
  | 'uniform';

/** Processing resolution preset. */
export type AsciiQuality = 'preview' | 'high' | 'max';

/** Grid resolution preset (base column count). */
export type AsciiDensity = 'low' | 'medium' | 'high' | 'ultra';

/** Where each glyph's fill color comes from. */
export type AsciiColorMode =
  /** Every glyph uses the sampled RGB of its source cell (default). */
  | 'original'
  /** Every glyph uses one user-chosen color. */
  | 'custom';

export interface ColorAsciiSettings {
  /** Character-selection strategy. */
  mode: AsciiRenderMode;

  /** Base grid density preset. */
  density: AsciiDensity;
  /** Processing resolution preset (scales the column count). */
  quality: AsciiQuality;
  /** Manual column override; `null` = derive from density + quality. */
  columnsOverride: number | null;

  /** Glyph font size in px. */
  charSize: number;
  /** Extra horizontal gap between glyph cells, in px (>= 0). */
  charSpacing: number;
  /** CSS font family stack used for rendering. */
  fontFamily: string;

  /** Brightness-mode ramp, ordered lightest -> heaviest ink (e.g. " .:-=+*#%@"). */
  charset: string;
  /** Uniform-mode glyph (single character). */
  uniformChar: string;
  /** Uniform mode: scale glyph opacity with cell brightness. */
  uniformVisibility: boolean;

  /** Perceived-brightness shift for character selection, -100..100. */
  brightness: number;
  /** Contrast expansion around mid grey for selection, -100..100. */
  contrast: number;
  /** Gamma exponent for selection; 1 = neutral, < 1 lifts midtones. */
  gamma: number;
  /** Shadow lift: smooth tone curve lift for dark regions, 0..100. */
  shadowLift: number;
  /** Color intensity multiplier, 0..200 (%). 100 = neutral. Selection is unaffected. */
  saturation: number;

  /** Glyph color source. */
  colorMode: AsciiColorMode;
  /** Monochrome glyph color when colorMode === 'custom' (any CSS color). */
  customColor: string;
  /** Canvas background color (any CSS color). */
  bgColor: string;

  /** Selection-brightness floor; cells below it render as background, 0..255. */
  threshold: number;
  /** Ordered (Bayer) dithering of the brightness ramp. */
  dither: boolean;
}

export const DEFAULT_COLOR_ASCII_SETTINGS: ColorAsciiSettings = {
  mode: 'brightness',
  density: 'high',
  quality: 'high',
  columnsOverride: null,
  charSize: 10,
  charSpacing: 1,
  fontFamily: "'JetBrains Mono', Consolas, monospace",
  charset: ' .:-=+*#%@',
  uniformChar: '@',
  uniformVisibility: true,
  brightness: 0,
  contrast: 5,
  gamma: 1,
  shadowLift: 15,
  saturation: 100,
  colorMode: 'original',
  customColor: '#00ff66',
  bgColor: '#000000',
  threshold: 5,
  dither: true,
};

/** A single resolved glyph cell of the ASCII grid. */
export interface AsciiCell {
  /** Rendered glyph; empty string = empty cell (background shows). */
  char: string;
  /** CSS color the glyph is drawn with. */
  color: string;
  /** Opacity multiplier 0..1 (uniform visibility mode uses this). */
  alpha: number;
}

/** Fully-resolved character grid handed to the renderer. */
export interface AsciiGrid {
  cols: number;
  rows: number;
  /** Row-major cell data, length = cols * rows. */
  cells: AsciiCell[];
  /** Number of non-empty cells (informational). */
  charCount: number;
}

/** Measured glyph geometry for one font family at one size. */
export interface FontMetrics {
  /** Widest advance width across the charset, in px. */
  advanceWidth: number;
  /** Cap-height-ish ascent of "M", in px. */
  ascent: number;
  /** Descent of "M", in px. */
  descent: number;
}

export interface ColorAsciiRenderResult {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** Non-empty glyphs drawn. */
  charCount: number;
  cols: number;
  rows: number;
  /** Resolved column count actually used. */
  columns: number;
}
