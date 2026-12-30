/**
 * Settings snapshot for artwork sharing.
 *
 * Builds the `settings` JSON submitted with POST /artworks by picking ONLY
 * the keys the backend allowlists for the given mode
 * (`supabase/functions/_shared/validation.ts` → ALLOWED_SETTINGS_KEYS).
 * Unknown keys are dropped client-side so submissions never fail on
 * backend allowlist validation.
 */

import type { PortraitOptions } from '../../../types';
import type { ColorAsciiSettings } from '../../../types/colorAscii';
import type { ShareableMode } from './validation';

/** Allowlists mirrored from the backend contract (single source of truth there). */
const BINARY_KEYS = [
  'density', 'charSize', 'brightness', 'contrast', 'threshold', 'charSpacing',
  'opacity', 'charColor', 'bgColor', 'isInverted', 'quality',
  'useCustomChars', 'customChars',
] as const;

const COLOR_ASCII_KEYS = [
  'mode', 'density', 'quality', 'columnsOverride', 'charSize', 'charSpacing',
  'fontFamily', 'charset', 'uniformChar', 'uniformVisibility', 'brightness',
  'contrast', 'gamma', 'shadowLift', 'saturation', 'colorMode', 'customColor',
  'bgColor', 'threshold', 'dither',
] as const;

/** Settings version currently understood by both engines. */
export const SETTINGS_VERSION = 1;

function pickKeys(source: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (key in source && source[key] !== undefined) {
      out[key] = source[key];
    }
  }
  return out;
}

/** Build the binary-mode settings snapshot from current PortraitOptions. */
export function buildBinarySettingsSnapshot(options: PortraitOptions): Record<string, unknown> {
  return pickKeys(options as unknown as Record<string, unknown>, BINARY_KEYS);
}

/** Build the color-ascii settings snapshot from current ColorAsciiSettings. */
export function buildColorAsciiSettingsSnapshot(
  settings: ColorAsciiSettings,
): Record<string, unknown> {
  return pickKeys(settings as unknown as Record<string, unknown>, COLOR_ASCII_KEYS);
}

/** Mode-dispatching helper used by the share dialog. */
export function buildSettingsSnapshot(
  mode: ShareableMode,
  renderSettings: PortraitOptions | ColorAsciiSettings,
): Record<string, unknown> {
  return mode === 'binary'
    ? buildBinarySettingsSnapshot(renderSettings as PortraitOptions)
    : buildColorAsciiSettingsSnapshot(renderSettings as ColorAsciiSettings);
}
