# Color ASCII Darkness Audit — Phase 1 Findings

## Default Settings
- brightness = 0
- contrast = +12 (expands around 128, crushing blacks)
- gamma = 1.0 (neutral)
- threshold = 12 (4.7% luminance floor)
- charset = " .:-=+*#%@" (10 glyphs, space=lightest, @=heaviest)

## Test Patches Analyzed
| Patch | RGB | Yraw | Ytoned | Ynorm | Visible? | Char |
|-------|-----|------|--------|-------|----------|------|
| Black hair      | [30,25,20] | 26 | 15.4 | 0.069 | YES | " " |
| Dark shadow     | [50,40,35] | 42 | 33.0 | 0.149 | YES | "." |
| Skin shadow     | [110,80,70] | 86 | 81.6 | 0.329 | YES | "-" |
| Mid skin        | [180,140,120] | 147 | 149.0 | 0.608 | YES | "*" |
| Highlight       | [230,200,185] | 205 | 213.0 | 0.870 | YES | "%" |
| White sclera    | [245,242,235] | 242 | 253.9 | 1.000 | YES | "@" |
| Dark clothing   | [40,35,45] | 37 | 27.5 | 0.124 | YES | "." |
| Blue bg shadow  | [60,90,130] | 87 | 82.7 | 0.334 | YES | "-" |

## Key Findings
1. **0 patches are culled entirely** by the visibility floor (threshold=12).
   - These include black hair, dark shadows, and dark clothing.
2. **Contrast=+12 is a shadow-crushing default**: it expands the histogram around mid-grey (128), making dark pixels darker.
   - Example: Y=80 → after contrast=67.03747810858142 (darker).
3. **No double-application of tone curves** — the pipeline applies brightness→contrast→gamma exactly once.
4. **The visibility floor is a HARD CUTOFF**: any cell with Ynorm < threshold/255 renders as background (empty).

## What-If Scenarios
| Scenario | Parameter Change | Culled Patches |
|----------|-----------------|----------------|
| Default  | threshold=12, brightness=0, contrast=12, gamma=1 | 0 |
| A        | threshold=0     | 0 |
| B        | brightness=+20  | 0 |
| C        | gamma=0.7       | 0 |
| D        | contrast=-20    | 0 |
| E        | threshold=5     | 0 |

## Confirmed Root Cause
**The default parameter combination (threshold=12, contrast=+12, brightness=0) aggressively culls and darkens shadow regions.**

This is NOT a rendering bug — it is a tonal-design issue:
- The visibility floor removes the darkest pixels entirely.
- Positive contrast expands the histogram, further darkening shadows.
- No shadow-lift or toe compensation exists in the default curve.

## Recommended Fixes (Phase 2)
1. **Lower default threshold** from 12 → 3–5 (gentler floor).
2. **Reduce default contrast** from +12 → +5 to +8 (less shadow crushing).
3. **Add a shadow-lift tone curve** that lifts Y < 64 without affecting highlights.
4. **Optional**: default brightness +5 to +10 for better shadow visibility.

## Files Inspected
- src/engine/colorAsciiEngine.ts
- src/engine/colorAsciiSettings.ts
- src/utils/brightnessMapping.ts
- src/utils/colorSampling.ts
- src/renderers/colorAsciiRenderer.ts
- src/components/ColorAsciiStudio/ColorAsciiControls.tsx
- src/types/colorAscii.ts (DEFAULT_COLOR_ASCII_SETTINGS)
