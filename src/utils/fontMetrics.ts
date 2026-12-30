/**
 * Font metrics measurement + caching for the Color ASCII engine.
 *
 * Characters are NOT square. Cell geometry must come from the actual
 * rendered font, otherwise portraits stretch, squash, or overlap.
 * Metrics are measured once per (family, size) pair and cached.
 */

import type { FontMetrics } from '../types/colorAscii';

const metricsCache = new Map<string, FontMetrics>();

/** Fallback ratios used when no real Canvas 2D context is available (tests). */
const FALLBACK_ADVANCE = 0.6; // of font size
const FALLBACK_ASCENT = 0.72; // of font size
const FALLBACK_DESCENT = 0.05; // of font size

/**
 * Measure the widest glyph advance and the M height of a font at a size.
 * Results are cached; repeated calls with the same key are O(1).
 */
export function measureFontMetrics(
  fontFamily: string,
  fontSizePx: number,
  sampleCharset: string,
): FontMetrics {
  const cacheKey = `${fontFamily}::${fontSizePx}`;
  const cached = metricsCache.get(cacheKey);
  if (cached) return cached;

  let metrics: FontMetrics;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    metrics = {
      advanceWidth: FALLBACK_ADVANCE * fontSizePx,
      ascent: FALLBACK_ASCENT * fontSizePx,
      descent: FALLBACK_DESCENT * fontSizePx,
    };
  } else {
    ctx.font = `${fontSizePx}px ${fontFamily}`;
    ctx.textBaseline = 'alphabetic';

    // Advance width: probe the sample charset; monospace fonts return the
    // same value for every glyph, proportional fonts differ.
    const probes = sampleCharset.length > 0 ? sampleCharset : 'M@# ';
    let maxWidth = 0;
    for (const ch of probes) {
      const w = ctx.measureText(ch).width;
      if (w > maxWidth) maxWidth = w;
    }
    // Guard against zero-width fonts (e.g. before webfont load).
    if (!(maxWidth > 0)) maxWidth = ctx.measureText('M').width;
    if (!(maxWidth > 0)) maxWidth = fontSizePx * FALLBACK_ADVANCE;

    const m = ctx.measureText('M');
    const ascent =
      m.actualBoundingBoxAscent && m.actualBoundingBoxAscent > 0
        ? m.actualBoundingBoxAscent
        : fontSizePx * FALLBACK_ASCENT;
    const descent =
      m.actualBoundingBoxDescent && m.actualBoundingBoxDescent > 0
        ? m.actualBoundingBoxDescent
        : fontSizePx * FALLBACK_DESCENT;

    metrics = { advanceWidth: maxWidth, ascent, descent };
  }

  metricsCache.set(cacheKey, metrics);
  return metrics;
}

/** Clear the metrics cache (used when webfonts finish loading). */
export function clearFontMetricsCache(): void {
  metricsCache.clear();
}
