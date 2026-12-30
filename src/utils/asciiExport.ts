/**
 * PNG export for the Color ASCII studio. Always renders the full-resolution
 * output canvas at the requested quality — never a screenshot of the preview.
 */

import { generateColorAscii } from '../engine/colorAsciiEngine';
import type { ColorAsciiSettings, ColorAsciiRenderResult } from '../types/colorAscii';
import { canvasToPngDataUrl } from './canvasUtils';
import { sanitizeFileName } from './imageUtils';

export interface ColorAsciiExportResult {
  fileName: string;
  width: number;
  height: number;
}

export type ColorAsciiExportTier = 'standard' | 'high' | 'max';

/**
 * Settings used per export tier. Standard/high reuse current settings (high
 * bumps quality); Max re-renders at Ultra density + Max quality.
 */
export function settingsForExportTier(
  settings: ColorAsciiSettings,
  tier: ColorAsciiExportTier,
): ColorAsciiSettings {
  switch (tier) {
    case 'high':
      return { ...settings, quality: 'high' };
    case 'max':
      return { ...settings, density: 'ultra', quality: 'max' };
    case 'standard':
    default:
      return settings;
  }
}

/** Render + download a Color ASCII PNG for the given tier. */
export async function exportColorAsciiPng(
  source: HTMLImageElement | HTMLCanvasElement,
  settings: ColorAsciiSettings,
  baseName: string,
  tier: ColorAsciiExportTier,
): Promise<ColorAsciiExportResult> {
  const result: ColorAsciiRenderResult = await generateColorAscii(
    source,
    settingsForExportTier(settings, tier),
  );

  const dataUrl = canvasToPngDataUrl(result.canvas);
  const suffix =
    tier === 'max' ? '-color-ascii-portrait-max' : tier === 'high' ? '-color-ascii-portrait-hd' : '-color-ascii-portrait';
  const fileName = `${sanitizeFileName(baseName)}${suffix}.png`;

  const link = document.createElement('a');
  link.download = fileName;
  link.href = dataUrl;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { fileName, width: result.width, height: result.height };
}
