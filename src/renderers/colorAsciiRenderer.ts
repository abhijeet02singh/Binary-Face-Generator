/**
 * Canvas 2D renderer for the Color ASCII grid.
 *
 * Rendering contract:
 *   - Every glyph is drawn with `fillText` using its per-cell RGB color.
 *   - Rows are processed in chunks with rAF yields so the UI stays live;
 *     renders are cancellable mid-flight.
 *   - Baseline is alphabetic with per-row vertical centering computed from
 *     measured metrics, giving stable glyph alignment across fonts.
 */

import type { AsciiGrid, ColorAsciiRenderResult } from '../types/colorAscii';

export interface AsciiRenderInput {
  grid: AsciiGrid;
  cellWidth: number;
  cellHeight: number;
  fontSizePx: number;
  fontFamily: string;
  bgColor: string;
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas;
}

/** Measure M-geometry for baseline centering (cheap; called once per render). */
function measureBaseline(fontFamily: string, fontSizePx: number): { ascent: number; mHeight: number } {
  const canvas = createCanvas(8, 8);
  const ctx = canvas.getContext('2d');
  if (!ctx) return { ascent: fontSizePx * 0.72, mHeight: fontSizePx * 0.72 };
  ctx.font = `${fontSizePx}px ${fontFamily}`;
  ctx.textBaseline = 'alphabetic';
  const m = ctx.measureText('M');
  const ascent =
    m.actualBoundingBoxAscent && m.actualBoundingBoxAscent > 0
      ? m.actualBoundingBoxAscent
      : fontSizePx * 0.72;
  return { ascent, mHeight: ascent };
}

/**
 * Render the ASCII grid to a fresh canvas.
 * `shouldCancel` is polled between row chunks; cancelled renders return the
 * partial canvas (callers discard stale results anyway).
 */
export async function renderAsciiGrid(
  input: AsciiRenderInput,
  shouldCancel: () => boolean = () => false,
  onProgress?: (fraction: number) => void,
): Promise<ColorAsciiRenderResult> {
  const { grid, cellWidth, cellHeight, fontSizePx, fontFamily, bgColor } = input;
  const { cols, rows, cells } = grid;

  const canvas = createCanvas(cols * cellWidth, rows * cellHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.');

  // Background first.
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Font + stable baseline strategy: center each glyph's visual box in its
  // cell using measured ascent.
  ctx.font = `${fontSizePx}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  const { ascent } = measureBaseline(fontFamily, fontSizePx);

  let charCount = 0;
  const CHUNK_ROWS = 24;

  for (let rowStart = 0; rowStart < rows; rowStart += CHUNK_ROWS) {
    if (shouldCancel()) break;
    const rowEnd = Math.min(rows, rowStart + CHUNK_ROWS);

    for (let y = rowStart; y < rowEnd; y++) {
      for (let x = 0; x < cols; x++) {
        const cell = cells[y * cols + x];
        if (!cell || cell.char === '') continue;

        ctx.globalAlpha = cell.alpha;
        ctx.fillStyle = cell.color;

        const cx = x * cellWidth + cellWidth / 2;
        // Vertically center the visual glyph box inside the cell.
        const cy = y * cellHeight + cellHeight / 2 + ascent / 2 - (cellHeight - fontSizePx) / 4;

        ctx.fillText(cell.char, cx, cy);
        charCount++;
      }
    }

    onProgress?.(rowEnd / rows);
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  }

  ctx.globalAlpha = 1;

  return {
    canvas,
    width: canvas.width,
    height: canvas.height,
    charCount,
    cols,
    rows,
    columns: cols,
  };
}
