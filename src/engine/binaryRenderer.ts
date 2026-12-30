/**
 * Canvas rendering of the binary character grid.
 *
 * Rendering strategy:
 *   - Each unique glyph is rasterized once into a small offscreen "atlas"
 *     canvas, then stamped into the output with `drawImage`. This avoids
 *     tens of thousands of text-shaping calls per render.
 *   - Rows are processed in chunks with `requestAnimationFrame` yields so the
 *     UI thread stays responsive, and rendering can be cancelled mid-flight.
 */

export interface RenderOptions {
  grid: Uint16Array; // per-cell char codes, 0 = skip
  cols: number;
  rows: number;
  cellWidth: number;
  cellHeight: number;
  fontSizePx: number;
  fontFamily: string;
  charColor: string;
  bgColor: string;
  opacity: number;
}

export interface RenderOutput {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  charCount: number;
}

interface GlyphSprite {
  canvas: HTMLCanvasElement;
  offsetX: number;
  offsetY: number;
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas;
}

/** Rasterize one glyph into an atlas tile sized to the full cell. */
function rasterizeGlyph(
  charCode: number,
  fontSizePx: number,
  fontFamily: string,
  color: string,
  cellWidth: number,
  cellHeight: number,
): GlyphSprite | null {
  const tile = createCanvas(cellWidth, cellHeight);
  const ctx = tile.getContext('2d');
  if (!ctx) return null;

  ctx.font = `${fontSizePx}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(String.fromCharCode(charCode), tile.width / 2, tile.height / 2);

  return { canvas: tile, offsetX: 0, offsetY: 0 };
}

/**
 * Render the grid. `shouldCancel` is polled between row chunks; when it
 * returns true the render stops early and returns what it has so far.
 */
export async function renderGrid(
  options: RenderOptions,
  shouldCancel: () => boolean = () => false,
  onProgress?: (fraction: number) => void,
): Promise<RenderOutput> {
  const {
    grid, cols, rows, cellWidth, cellHeight,
    fontSizePx, fontFamily, charColor, bgColor, opacity,
  } = options;

  const canvas = createCanvas(cols * cellWidth, rows * cellHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.');

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Build the glyph atlas for all characters that actually appear.
  const atlas = new Map<number, GlyphSprite>();
  const unique = new Set<number>();
  for (let i = 0; i < grid.length; i++) if (grid[i] !== 0) unique.add(grid[i]);
  for (const code of unique) {
    const sprite = rasterizeGlyph(code, fontSizePx, fontFamily, charColor, cellWidth, cellHeight);
    if (sprite) atlas.set(code, sprite);
  }

  ctx.globalAlpha = Math.max(0.05, Math.min(1, opacity));

  let charCount = 0;
  const CHUNK_ROWS = 24;

  for (let rowStart = 0; rowStart < rows; rowStart += CHUNK_ROWS) {
    if (shouldCancel()) break;
    const rowEnd = Math.min(rows, rowStart + CHUNK_ROWS);

    for (let y = rowStart; y < rowEnd; y++) {
      for (let x = 0; x < cols; x++) {
        const code = grid[y * cols + x];
        if (code === 0) continue;
        const sprite = atlas.get(code);
        if (!sprite) continue;
        ctx.drawImage(sprite.canvas, x * cellWidth, y * cellHeight, cellWidth, cellHeight);
        charCount++;
      }
    }

    onProgress?.(rowEnd / rows);
    // Yield to the event loop so spinners/zoom controls stay live.
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  }

  return { canvas, width: canvas.width, height: canvas.height, charCount };
}

/** Default monospaced font stack for the portraits. */
export const MONO_FONT_STACK =
  "'JetBrains Mono', 'Cascadia Mono', 'Consolas', 'Courier New', monospace";
