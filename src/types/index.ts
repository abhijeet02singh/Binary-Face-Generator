/**
 * Core type definitions for the Binary Face Generator.
 */

export type DensityPreset = 'low' | 'medium' | 'high' | 'ultra';

export type QualityPreset = 'preview' | 'high' | 'ultra';

export interface PortraitOptions {
  /** Grid resolution preset — number of character columns. */
  density: DensityPreset;
  /** Font size of each binary character, in px. */
  charSize: number;
  /** Luminance shift applied to the sampled grid, -100..100. */
  brightness: number;
  /** Contrast expansion around mid grey, -100..100. */
  contrast: number;
  /** Cells whose (post-adjustment) intensity falls below this are skipped, 0..255. */
  threshold: number;
  /** Extra horizontal gap between characters, in px. */
  charSpacing: number;
  /** Global opacity multiplier for rendered characters, 0.2..1. */
  opacity: number;
  /** Character glyph color (any CSS color). */
  charColor: string;
  /** Canvas background color (any CSS color). */
  bgColor: string;
  /** Photographic negative mode: flips intensity before mapping. */
  isInverted: boolean;
  /** Sampling/render quality preset. */
  quality: QualityPreset;
  /** Allow a custom character pool instead of the plain "01" pair. */
  useCustomChars: boolean;
  /** Glyph pool ordered lightest → heaviest ink (e.g. "01" or " .:-=+*#%@").
   *  Dark source regions pick glyphs from the end of the pool. */
  customChars: string;
}

export const DEFAULT_OPTIONS: PortraitOptions = {
  density: 'high',
  charSize: 10,
  brightness: 0,
  contrast: 18,
  threshold: 20,
  charSpacing: 1,
  opacity: 1,
  charColor: '#00ff66',
  bgColor: '#090a0f',
  isInverted: false,
  quality: 'high',
  useCustomChars: false,
  customChars: '01',
};

/** Metadata about an uploaded photograph. */
export interface UploadedImage {
  /** Object URL for display / decoding. Revoked on replace/clear. */
  src: string;
  name: string;
  width: number;
  height: number;
  sizeKB: number;
}

export interface EngineError {
  message: string;
}
