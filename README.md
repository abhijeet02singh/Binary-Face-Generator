# BinaryFace Studio

A creative studio with two portrait engines that reconstruct any photograph
entirely from characters — rendered locally in your browser. No uploads, no
backend, no telemetry: your photos never leave your device.

![Stack](https://img.shields.io/badge/React%2019-Vite%206-00ff66) ![License](https://img.shields.io/badge/license-MIT-blue)

## ✨ Features

### Binary Portrait — "Turn your face into code."

- **Binary portrait engine** — photographs are sampled into a character grid
  and mapped to `0`/`1` glyphs with deterministic 8×8 ordered (Bayer) dithering,
  reproducing smooth photographic gradients from just two characters.
- **Full manual control** — density (Low → Ultra), processing quality, character
  size, spacing, brightness, contrast, threshold, opacity, glyph/background
  colors (presets + custom picker), and standard/inverted binary modes.
- **Live preview workspace** — zoom to 800%, pan, fit-to-screen, and a draggable
  before/after comparison slider against the original photo.
- **PNG export** — download the exact full-resolution render, plus a one-click
  high-resolution export that re-renders at Ultra density.

### Color ASCII — "Transform every pixel into a character."

- **Color ASCII engine** — an independent pipeline that resamples the photo into
  a character grid, keeps each cell's original RGB color, and picks a glyph from
  perceived (Rec. 709) luminance — producing colorful ASCII portraits that read
  like a photograph from a distance and like plain text up close.
- **Two output modes** — *Brightness* mode maps the tone ramp
  `" .:-=+*#%@"` (configurable) to light, and *Uniform* mode renders one
  repeating character (`@`, `A`, `#`, `*`, `0`, `1`, `$`, or your own) with
  optional brightness-based visibility falloff.
- **Color faithful** — cells are painted with their sampled source RGB by
  default, or a single custom color for a monochrome look; saturation is applied
  only to cell color and never influences glyph selection.
- **Aspect-true grid** — rows derive from real font metrics (cell width vs. line
  height), so faces never stretch or squash; density presets, column override,
  size, spacing, and font family are all adjustable.
- **Tiered export** — PNG at current settings, High-res, and Max quality (Ultra
  density re-render) with descriptive filenames.

### Shared foundation

- **Robust upload flow** — drag & drop or browse, JPG/PNG/WebP up to 20 MB,
  clear validation errors, replace/remove with proper object-URL cleanup.
- **Private by design** — every pipeline stage runs in your browser via the
  Canvas API. Nothing is ever transmitted.

## 🚀 Getting Started

```bash
# 1. Install dependencies
npm install

# 2. Start the dev server (http://localhost:5173)
npm run dev

# 3. Build for production
npm run build

# 4. Run the unit test suite
npm test

# 5. Lint
npm run lint
```

Requires Node.js 18+.

## 🖥️ Usage

1. **Pick a studio** — use the tabs in the header: *Binary Portrait* or
   *Color ASCII*. Each keeps its own settings; **Reset** in the header clears
   the active studio.
2. **Upload** a photograph (drag & drop, browse, or pick a sample portrait).
3. **Adjust** — tune mode, density, size, tone and colors in the left panel;
   the preview updates live (debounced for smoothness).
4. **Inspect** — zoom in to verify individual glyphs; use the Compare slider to
   slide between the original photo and the rendered portrait.
5. **Export** — download a PNG at current settings, or a high-resolution render
   (Binary: high-res; Color ASCII: High-res and Max quality tiers).

### Tips for best results

- Use a **well-lit, front-facing** photo with clear contrast between the face
  and background.
- *Binary Portrait*: try **Inverted** mode for dark backgrounds with light
  hair; raise **Contrast** (30–60) and lower **Threshold** to deepen shadows;
  **Ultra density + small character size** gives the most photographic look.
- *Color ASCII*: keep **saturation** moderate (80–140) so faces stay natural;
  try charset presets (**Classic**, **Dense**, **Blocks**, **Minimal**) for
  different textures; raise the **visibility floor** to drop dark noise; use
  **Custom color** for a clean monochrome poster look.

## 🏗️ Architecture

```
src/
├── components/              # UI layer (React + Tailwind)
│   ├── Header.tsx              # Branding, module tabs, reset
│   ├── UploadPanel.tsx         # Drag&drop upload, validation, samples
│   ├── ControlPanel.tsx        # Binary PortraitOptions controls
│   ├── BinaryPreview.tsx       # Zoom/pan preview, progress, states
│   ├── ComparisonView.tsx      # Draggable before/after slider
│   ├── ExportPanel.tsx         # Binary PNG + high-res export
│   ├── BinaryStudio.tsx        # Binary studio composition
│   └── ColorAsciiStudio/       # Color ASCII studio
│       ├── ColorAsciiStudio.tsx      # Composition + info rail
│       ├── ColorAsciiControls.tsx    # Mode/adjustment/color groups
│       ├── ColorAsciiPreview.tsx     # Zoom/pan/compare preview
│       └── ColorAsciiExport.tsx      # PNG / High-res / Max export
├── engine/                  # Image-processing cores (no React)
│   ├── binaryPortraitEngine.ts   # Binary pipeline facade
│   ├── imagePreprocessor.ts      # Grid planning, sampling, auto-levels
│   ├── grayscale.ts              # BT.601 luminance + color utils
│   ├── contrast.ts               # Brightness/contrast/gamma math
│   ├── binaryMapper.ts           # Bayer-dither character selection
│   ├── binaryRenderer.ts         # Glyph-atlas canvas renderer
│   ├── colorAsciiEngine.ts       # Color ASCII pipeline (grid + tone)
│   └── colorAsciiSettings.ts     # Settings normalization/clamping
├── renderers/
│   └── colorAsciiRenderer.ts     # Chunked, cancellable glyph renderer
├── hooks/
│   ├── useImageUpload.ts     # File validation + object-URL lifecycle
│   ├── useBinaryPortrait.ts  # Debounced, cancellable binary runs
│   └── useColorAscii.ts      # Debounced, cancellable ASCII runs
├── utils/
│   ├── canvasUtils.ts        # Font metrics, safe data-URL conversion
│   ├── imageUtils.ts         # Validation, decoding, formatting
│   ├── exportUtils.ts        # PNG blob download
│   ├── colorSampling.ts      # High-quality grid color sampling
│   ├── brightnessMapping.ts  # Rec.709 luminance, charset, dithering
│   └── asciiExport.ts        # Export tiers + filenames
├── types/
│   ├── index.ts              # Binary option/result interfaces
│   └── colorAscii.ts         # Color ASCII settings/grid/result types
└── test/                     # Vitest unit tests
```

### Rendering pipelines

```
Binary Portrait:
Photo → Grid plan → Sample (high-quality downscale)
      → Luminance (BT.601) → Auto-levels → Tone (brightness/contrast/gamma)
      → Sharpen (unsharp mask) → Invert (optional)
      → Bayer-dither glyph mapping → Atlas-rendered canvas → PNG

Color ASCII:
Photo → Grid plan (columns × aspect × real font metrics)
      → Color sampling (per-cell RGB) → Luminance (Rec. 709)
      → Tone (brightness/contrast/gamma) → Charset mapping (+ Bayer dithering)
      → Per-glyph colored fillText rendering → PNG
```

Key engineering details:

- **Deterministic dithering** — glyph choice is a pure function of intensity
  and grid position (8×8 Bayer matrix); no `Math.random()` anywhere, so
  re-renders are pixel-stable and unit-testable.
- **Glyph atlas rendering (binary)** — each unique glyph is rasterized once and
  stamped with `drawImage`, avoiding tens of thousands of text-shaping calls.
- **Cooperative yielding** — both renderers process rows in chunks and yield
  via `requestAnimationFrame`, keeping the UI responsive; runs are
  latest-wins cancellable to avoid stale results.
- **Saturation isolation (color ASCII)** — saturation math applies only to the
  rendered cell color; glyph selection always uses the unmodified luminance.
- **Memory hygiene** — object URLs are revoked on replace/unmount, canvases are
  per-run, and React state never holds decoded pixel buffers.

## 🧪 Testing

`npm test` runs Vitest with happy-dom:

- **Grayscale** — BT.601 weights, clamping, hex parsing.
- **Tone** — brightness/contrast factors, gamma shaping, inversion.
- **Preprocessing** — density/quality grid planning, aspect preservation,
  auto-levels histogram stretching, sharpening.
- **Mapping** — dark→`1`/bright→`0`, threshold/alpha cutoffs, determinism,
  custom character pools, Bayer tiling bounds.
- **Color ASCII engine** — Rec.709 brightness, charset normalization, ramp
  ordering, uniform mode alpha falloff, grid planning, settings clamping.
- **Color ASCII pipeline** — color preservation (no grayscale leakage),
  saturation isolation from selection, dither bounds, threshold floors.
- **Color ASCII UI** — control groups, mode switching, export tier wiring.
- **Upload/export utils** — validation errors, byte formatting, name
  sanitization, export naming.

## 📋 Requirements & Limitations

- Modern browser with Canvas 2D support (Chrome, Edge, Firefox, Safari).
- Ultra / Max-quality exports on very large photos may take a few seconds.
- Web Workers are not used; the chunked rAF renderers keep the main thread
  responsive instead (a Worker path is a straightforward future upgrade).

## 📄 License

MIT
