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
function samplePixelColor(rgba, offset) {
  return {
    r: rgba[offset],
    g: rgba[offset + 1],
    b: rgba[offset + 2]
  };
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
export {
  applySaturation,
  clampByte,
  rgbToCss,
  sampleColorGrid,
  samplePixelColor,
  samplePixelColorInto
};
