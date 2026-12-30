// src/types/colorAscii.ts
var DEFAULT_COLOR_ASCII_SETTINGS = {
  mode: "brightness",
  density: "high",
  quality: "high",
  columnsOverride: null,
  charSize: 10,
  charSpacing: 1,
  fontFamily: "'JetBrains Mono', Consolas, monospace",
  charset: " .:-=+*#%@",
  uniformChar: "@",
  uniformVisibility: true,
  brightness: 0,
  contrast: 5,
  gamma: 1,
  shadowLift: 15,
  saturation: 100,
  colorMode: "original",
  customColor: "#00ff66",
  bgColor: "#000000",
  threshold: 5,
  dither: true
};

// src/engine/colorAsciiSettings.ts
var QUALITIES = ["preview", "high", "max"];
var DENSITIES = ["low", "medium", "high", "ultra"];
var MODES = ["brightness", "uniform"];
var COLOR_MODES = ["original", "custom"];
function clampNumber(value, min, max, fallback) {
  if (typeof value !== "number" || Number.isNaN(value)) return fallback;
  return Math.max(min, Math.min(max, value));
}
function pick(value, allowed, fallback) {
  return allowed.includes(value) ? value : fallback;
}
function safeColor(value, fallback) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed) || /^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+/.test(trimmed)) return trimmed;
  return fallback;
}
function normalizeColorAsciiSettings(raw) {
  const d = DEFAULT_COLOR_ASCII_SETTINGS;
  const charsetRaw = typeof raw.charset === "string" && raw.charset.length > 0 ? raw.charset : d.charset;
  const uniformRaw = typeof raw.uniformChar === "string" ? raw.uniformChar : d.uniformChar;
  const uniformChar = [...uniformRaw.trim()][0] ?? d.uniformChar;
  const uniformCharSafe = uniformChar === "" ? d.uniformChar : uniformChar;
  const columnsRaw = raw.columnsOverride;
  const columnsOverride = columnsRaw === null || columnsRaw === void 0 ? null : Math.max(16, Math.min(600, Math.round(columnsRaw)));
  return {
    mode: pick(raw.mode, MODES, d.mode),
    density: pick(raw.density, DENSITIES, d.density),
    quality: pick(raw.quality, QUALITIES, d.quality),
    columnsOverride,
    charSize: clampNumber(raw.charSize ?? d.charSize, 4, 28, d.charSize),
    charSpacing: clampNumber(raw.charSpacing ?? d.charSpacing, 0, 10, d.charSpacing),
    fontFamily: typeof raw.fontFamily === "string" && raw.fontFamily.trim().length > 0 ? raw.fontFamily : d.fontFamily,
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
    dither: raw.dither ?? d.dither
  };
}

// src/utils/colorSampling.ts
function sampleColorGrid(source, cols, rows) {
  const offscreen = document.createElement("canvas");
  offscreen.width = cols;
  offscreen.height = rows;
  const ctx = offscreen.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context is unavailable in this browser.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, cols, rows);
  return {
    rgba: ctx.getImageData(0, 0, cols, rows).data,
    cols,
    rows
  };
}
function samplePixelColorInto(rgba, offset, out) {
  out.r = rgba[offset];
  out.g = rgba[offset + 1];
  out.b = rgba[offset + 2];
  return out;
}
function clampByte(value) {
  return value < 0 ? 0 : value > 255 ? 255 : value;
}
function applySaturation(color, saturationPercent) {
  if (saturationPercent === 100) return;
  const k = Math.max(0, Math.min(200, saturationPercent)) / 100;
  const lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
  color.r = clampByte(lum + (color.r - lum) * k);
  color.g = clampByte(lum + (color.g - lum) * k);
  color.b = clampByte(lum + (color.b - lum) * k);
}
function rgbToCss({ r, g, b }) {
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

// src/utils/brightnessMapping.ts
function calculateBrightness(r, g, b) {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return Math.round(clampByte(y));
}
function contrastFactor(contrastPercent) {
  const c = Math.max(-100, Math.min(100, contrastPercent)) / 100 * 255;
  return 259 * (c + 255) / (255 * (259 - c));
}
function applySelectionTone(y, brightness, contrast, gamma) {
  let v = y + brightness;
  v = contrastFactor(contrast) * (v - 128) + 128;
  if (gamma !== 1) v = 255 * Math.pow(Math.max(0, v) / 255, gamma);
  return clampByte(v);
}
function applyTonalCurve(y, gamma = 1, shadowLift = 0, outputGamma = 1) {
  let v = 255 * Math.pow(Math.max(0, y) / 255, gamma);
  if (shadowLift > 0) {
    const lift = shadowLift / 100;
    const t = Math.max(0, Math.min(1, v / 255));
    let liftAmount;
    if (t < 0.2) {
      liftAmount = t * 4;
    } else {
      liftAmount = 3 * t * t - 2 * t * t * t;
    }
    v = v + liftAmount * lift * 64;
  }
  if (outputGamma !== 1 && v > 0) {
    v = 255 * Math.pow(v / 255, outputGamma);
  }
  return clampByte(v);
}
function normalizeCharacterSet(charset) {
  const cleaned = charset.replace(/\s+/g, " ");
  const seen = /* @__PURE__ */ new Set();
  let out = "";
  for (const ch of cleaned) {
    const code = ch.charCodeAt(0);
    if (code < 32 || code === 127) continue;
    if (!seen.has(ch)) {
      seen.add(ch);
      out += ch;
    }
  }
  return out;
}
function mapBrightnessToCharacter(brightness, ramp) {
  if (ramp.length === 0) return "";
  const t = Math.max(0, Math.min(1, brightness / 255));
  const index = Math.min(ramp.length - 1, Math.floor(t * ramp.length));
  return ramp[index];
}
var BAYER_SIZE = 8;
var BAYER = (() => {
  let m = [[0]];
  for (let size = 1; size < BAYER_SIZE; size *= 2) {
    const next = Array.from({ length: size * 2 }, () => new Array(size * 2).fill(0));
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const v = m[y][x] * 4;
        next[y][x] = v;
        next[y][x + size] = v + 2;
        next[y + size][x] = v + 3;
        next[y + size][x + size] = v + 1;
      }
    }
    m = next;
  }
  const total = BAYER_SIZE * BAYER_SIZE;
  return m.map((row) => row.map((v) => v / total - 0.5));
})();
function bayerOffset(x, y) {
  return BAYER[y % BAYER_SIZE][x % BAYER_SIZE];
}
function createAsciiGrid({ sampled, settings, ramp }) {
  const { rgba, cols, rows } = sampled;
  const count = cols * rows;
  const cells = new Array(count);
  const {
    mode,
    uniformChar,
    uniformVisibility,
    brightness,
    contrast,
    gamma,
    shadowLift,
    saturation,
    colorMode,
    customColor,
    threshold,
    dither
  } = settings;
  const color = { r: 0, g: 0, b: 0 };
  const thresholdNorm = Math.max(0, Math.min(1, threshold / 255));
  const hasRamp = ramp.length > 0;
  let charCount = 0;
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    if (rgba[o + 3] < 24) {
      cells[i] = { char: "", color: "", alpha: 0 };
      continue;
    }
    samplePixelColorInto(rgba, o, color);
    const yRaw = calculateBrightness(color.r, color.g, color.b);
    const yToned = applySelectionTone(yRaw, brightness, contrast, gamma);
    const yLifted = applyTonalCurve(yToned, 1, shadowLift, 1);
    const yNorm = yLifted / 255;
    let char;
    let alpha = 1;
    if (mode === "uniform") {
      char = uniformChar;
      if (uniformVisibility) {
        alpha = 0.25 + 0.75 * yNorm;
      }
    } else {
      const dithered = dither ? yNorm + bayerOffset(i % cols, i / cols | 0) * 0.9 : yNorm;
      char = hasRamp ? mapBrightnessToCharacter(Math.max(0, dithered) * 255, ramp) : "";
    }
    if (char === "" || char === " " || yNorm < thresholdNorm) {
      cells[i] = { char: "", color: "", alpha: 0 };
      continue;
    }
    let cssColor;
    if (colorMode === "custom") {
      cssColor = customColor;
    } else {
      applySaturation(color, saturation);
      cssColor = rgbToCss(color);
    }
    cells[i] = { char, color: cssColor, alpha };
    charCount++;
  }
  return { cells, cols, rows, charCount };
}

// src/utils/fontMetrics.ts
var metricsCache = /* @__PURE__ */ new Map();
var FALLBACK_ADVANCE = 0.6;
var FALLBACK_ASCENT = 0.72;
var FALLBACK_DESCENT = 0.05;
function measureFontMetrics(fontFamily, fontSizePx, sampleCharset) {
  const cacheKey = `${fontFamily}::${fontSizePx}`;
  const cached = metricsCache.get(cacheKey);
  if (cached) return cached;
  let metrics;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    metrics = {
      advanceWidth: FALLBACK_ADVANCE * fontSizePx,
      ascent: FALLBACK_ASCENT * fontSizePx,
      descent: FALLBACK_DESCENT * fontSizePx
    };
  } else {
    ctx.font = `${fontSizePx}px ${fontFamily}`;
    ctx.textBaseline = "alphabetic";
    const probes = sampleCharset.length > 0 ? sampleCharset : "M@# ";
    let maxWidth = 0;
    for (const ch of probes) {
      const w = ctx.measureText(ch).width;
      if (w > maxWidth) maxWidth = w;
    }
    if (!(maxWidth > 0)) maxWidth = ctx.measureText("M").width;
    if (!(maxWidth > 0)) maxWidth = fontSizePx * FALLBACK_ADVANCE;
    const m = ctx.measureText("M");
    const ascent = m.actualBoundingBoxAscent && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : fontSizePx * FALLBACK_ASCENT;
    const descent = m.actualBoundingBoxDescent && m.actualBoundingBoxDescent > 0 ? m.actualBoundingBoxDescent : fontSizePx * FALLBACK_DESCENT;
    metrics = { advanceWidth: maxWidth, ascent, descent };
  }
  metricsCache.set(cacheKey, metrics);
  return metrics;
}

// src/renderers/colorAsciiRenderer.ts
function createCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  return canvas;
}
function measureBaseline(fontFamily, fontSizePx) {
  const canvas = createCanvas(8, 8);
  const ctx = canvas.getContext("2d");
  if (!ctx) return { ascent: fontSizePx * 0.72, mHeight: fontSizePx * 0.72 };
  ctx.font = `${fontSizePx}px ${fontFamily}`;
  ctx.textBaseline = "alphabetic";
  const m = ctx.measureText("M");
  const ascent = m.actualBoundingBoxAscent && m.actualBoundingBoxAscent > 0 ? m.actualBoundingBoxAscent : fontSizePx * 0.72;
  return { ascent, mHeight: ascent };
}
async function renderAsciiGrid(input, shouldCancel = () => false, onProgress) {
  const { grid, cellWidth, cellHeight, fontSizePx, fontFamily, bgColor } = input;
  const { cols, rows, cells } = grid;
  const canvas = createCanvas(cols * cellWidth, rows * cellHeight);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context is unavailable in this browser.");
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `${fontSizePx}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const { ascent } = measureBaseline(fontFamily, fontSizePx);
  let charCount = 0;
  const CHUNK_ROWS = 24;
  for (let rowStart = 0; rowStart < rows; rowStart += CHUNK_ROWS) {
    if (shouldCancel()) break;
    const rowEnd = Math.min(rows, rowStart + CHUNK_ROWS);
    for (let y = rowStart; y < rowEnd; y++) {
      for (let x = 0; x < cols; x++) {
        const cell = cells[y * cols + x];
        if (!cell || cell.char === "") continue;
        ctx.globalAlpha = cell.alpha;
        ctx.fillStyle = cell.color;
        const cx = x * cellWidth + cellWidth / 2;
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
    columns: cols
  };
}

// src/engine/colorAsciiEngine.ts
var ASCII_DENSITY_COLS = {
  low: 90,
  medium: 130,
  high: 180,
  ultra: 250
};
var ASCII_QUALITY_SCALE = {
  preview: 0.7,
  high: 1,
  max: 1.6
};
var LINE_HEIGHT_RATIO = 1;
function planAsciiGrid(imgWidth, imgHeight, settings, advanceWidth, fontSizePx) {
  const cols = Math.max(
    16,
    Math.round(
      (settings.columnsOverride ?? ASCII_DENSITY_COLS[settings.density]) * ASCII_QUALITY_SCALE[settings.quality]
    )
  );
  const cellWidth = Math.max(2, advanceWidth + settings.charSpacing);
  const cellHeight = Math.max(2, fontSizePx * LINE_HEIGHT_RATIO + settings.charSpacing * 0.5);
  const aspect = imgHeight / imgWidth;
  const rows = Math.max(8, Math.round(cols * aspect * (cellWidth / cellHeight)));
  return {
    cols,
    rows,
    cellWidth,
    cellHeight,
    width: Math.round(cols * cellWidth),
    height: Math.round(rows * cellHeight)
  };
}
async function ensureFontReady(fontFamily, fontSizePx) {
  if (typeof document === "undefined" || !("fonts" in document)) return;
  try {
    const primary = fontFamily.split(",")[0]?.trim().replace(/['"]/g, "");
    if (primary && primary !== "monospace" && primary !== "serif" && primary !== "sans-serif") {
      await document.fonts.load(`${fontSizePx}px "${primary}"`);
    }
    await document.fonts.ready;
  } catch {
  }
}
async function generateColorAscii(source, rawSettings, hooks = {}) {
  const { onProgress, shouldCancel } = hooks;
  const settings = normalizeColorAsciiSettings(rawSettings);
  if (shouldCancel?.()) throw new DOMException("Cancelled", "AbortError");
  await ensureFontReady(settings.fontFamily, settings.charSize);
  const ramp = normalizeCharacterSet(settings.charset);
  const probeCharset = settings.mode === "uniform" ? settings.uniformChar + ramp : ramp;
  const metrics = measureFontMetrics(settings.fontFamily, settings.charSize, probeCharset);
  if (shouldCancel?.()) throw new DOMException("Cancelled", "AbortError");
  const imgWidth = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const imgHeight = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (!imgWidth || !imgHeight) throw new Error("Image has no dimensions.");
  const plan = planAsciiGrid(imgWidth, imgHeight, settings, metrics.advanceWidth, settings.charSize);
  onProgress?.(0.1);
  if (shouldCancel?.()) throw new DOMException("Cancelled", "AbortError");
  const sampled = sampleColorGrid(source, plan.cols, plan.rows);
  onProgress?.(0.3);
  if (shouldCancel?.()) throw new DOMException("Cancelled", "AbortError");
  const grid = createAsciiGrid({ sampled, settings, ramp });
  onProgress?.(0.45);
  if (shouldCancel?.()) throw new DOMException("Cancelled", "AbortError");
  const output = await renderAsciiGrid(
    {
      grid,
      cellWidth: plan.cellWidth,
      cellHeight: plan.cellHeight,
      fontSizePx: settings.charSize,
      fontFamily: settings.fontFamily,
      bgColor: settings.bgColor
    },
    shouldCancel,
    (fraction) => onProgress?.(0.45 + fraction * 0.55)
  );
  return {
    ...output,
    cols: plan.cols,
    rows: plan.rows,
    columns: plan.cols
  };
}
export {
  ASCII_DENSITY_COLS,
  ASCII_QUALITY_SCALE,
  generateColorAscii,
  normalizeColorAsciiSettings,
  planAsciiGrid
};
