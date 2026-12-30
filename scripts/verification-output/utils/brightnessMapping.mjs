// src/utils/colorSampling.ts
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
export {
  applySelectionTone,
  applyTonalCurve,
  bayerOffset,
  calculateBrightness,
  contrastFactor,
  createAsciiGrid,
  mapBrightnessToCharacter,
  normalizeCharacterSet
};
