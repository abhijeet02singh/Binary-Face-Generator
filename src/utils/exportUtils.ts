/**
 * PNG export helpers. Renders the *full-resolution* canvas (never a scaled
 * preview) into a Blob and triggers a browser download.
 */

import { canvasToPngDataUrl } from './canvasUtils';
import { sanitizeFileName } from './imageUtils';

export interface ExportResult {
  fileName: string;
  width: number;
  height: number;
}

/**
 * Convert a canvas to a PNG Blob (no download triggered).
 * Used by the Share & Embed Get Link flow to upload the exact rendered
 * artwork. Returns null when the browser refuses (tainted canvas, quota).
 */
export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob(
        (blob) => resolve(blob && blob.size > 0 ? blob : null),
        'image/png',
      );
    } catch {
      resolve(null);
    }
  });
}

/** Trigger a PNG download of a canvas with a meaningful file name. */
export function downloadCanvasAsPng(
  canvas: HTMLCanvasElement,
  baseName: string,
  suffix = '',
): ExportResult {
  const dataUrl = canvasToPngDataUrl(canvas);
  const fileName = `${sanitizeFileName(baseName)}${suffix}.png`;

  const link = document.createElement('a');
  link.download = fileName;
  link.href = dataUrl;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  return { fileName, width: canvas.width, height: canvas.height };
}
