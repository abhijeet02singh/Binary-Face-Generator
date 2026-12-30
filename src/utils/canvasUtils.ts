/**
 * Shared canvas helpers: font metric probing and safe data-URL conversion.
 */

/** Measure the true advance width of a monospace glyph at a given font size. */
export function measureMonoAdvance(fontSizePx: number, fontFamily: string): number {
  const probe = document.createElement('canvas');
  probe.width = 32;
  probe.height = 32;
  const ctx = probe.getContext('2d');
  if (!ctx) return fontSizePx * 0.6;
  ctx.font = `${fontSizePx}px ${fontFamily}`;
  const width = ctx.measureText('0').width;
  return width > 0 ? width : fontSizePx * 0.6;
}

/** Convert a canvas to a PNG data URL, guarding against tainted canvases. */
export function canvasToPngDataUrl(canvas: HTMLCanvasElement): string {
  try {
    return canvas.toDataURL('image/png');
  } catch {
    throw new Error(
      'Export blocked: the image came from another domain without CORS permission.',
    );
  }
}
