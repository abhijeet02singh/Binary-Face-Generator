# Phase 1 Repository Audit Note

**Date:** 2026-12-13 · **Scope:** Pre-implementation inspection for the Share & Embed backend foundation.

## Current repository architecture

- **Pure client-side SPA.** React 19 + Vite 6 + TypeScript 5.6, Tailwind CSS 3, no router library, no backend, no database, no auth, no `fetch` calls to any first-party API.
- Two studio modules composed in `src/App.tsx` behind a tabbed `Header`:
  - `BinaryStudio` (engine: `src/engine/binaryPortraitEngine.ts`, options: `PortraitOptions`)
  - `ColorAsciiStudio` (engine: `src/engine/colorAsciiEngine.ts`, settings: `ColorAsciiSettings`)
- Export pipeline produces full-resolution PNGs client-side:
  - Binary: `src/components/ExportPanel.tsx` → `useBinaryPortrait.generateNow` → `downloadCanvasAsPng` (`src/utils/exportUtils.ts`)
  - Color ASCII: `src/components/ColorAsciiStudio/ColorAsciiExport.tsx` → `exportColorAsciiPng` (`src/utils/asciiExport.ts`) → `canvasToPngDataUrl` (`canvas.toDataURL('image/png')` → anchor download)
  - Sharing (Phase 2+) can reuse these renders as a `Blob` without touching the engines.
- No `docs/` directory, no `supabase/` directory, no env files, **no `.gitignore`** (the directory is not a git repository at all), no service worker / PWA.

## Existing test commands

- `npm test` → `vitest run` (Vitest 2.1.8, `environment: 'happy-dom'`, setup file `src/test/setup.ts`).
- Test convention: `src/test/*.test.ts` (engine, pipeline, UI and utils suites).
- `npm run lint` → ESLint 9 flat config, `**/*.{ts,tsx}`, browser globals.
- `npm run build` → `tsc -b && vite build` (tsconfig `include: ["src"]`, strict, `allowImportingTsExtensions`).

## Existing environment configuration

- None. No `.env*` files, no env-var conventions beyond `import.meta` defaults. `.env.example` must be created; `.gitignore` must be created (repo is not yet under git).

## Supabase CLI availability

- **Not installed** (`supabase` is not recognized). Per the Phase 1 constraints, no global tooling is installed. The migration SQL, `config.toml` and Edge Function source are still created; exact local setup commands are documented instead of executed.

## Dependency / runtime constraints

- Node v24.13.0, npm 11.6.2. `crypto.subtle`, `btoa`, `Request`/`Response`/`FormData` are available for tests.
- Runtime dependencies are `react`, `react-dom`, `lucide-react` only — **no Supabase client SDK**. Phase 1 intentionally does not add one (Edge Functions are server-side; the browser SDK belongs to Phase 2 wiring).
- tsconfig only includes `src`; `supabase/functions/_shared` must be added to `include` (it is pure TypeScript, DOM/Web-API based, no Deno globals) so `tsc -b` type-checks it. The Deno entry file (`artworks/index.ts`) stays outside `tsc`/ESLint scope (Deno globals) and is type-checked by Deno tooling only.

## Rendering / regression guard

- Phase 1 adds **no imports** from `src/engine/*`, `src/renderers/*` or `src/utils/export*` into sharing code. No existing file's runtime behavior is modified (only `tsconfig.json` gains an include path and ESLint gains an ignore).

## Proposed Phase 1 file changes

- New: `supabase/` (config.toml, 1 SQL migration, `_shared/*.ts`, `artworks/handler.ts` + `artworks/index.ts`), `src/features/sharing/types/sharing.ts`, `src/services/artworkApi.ts`, `src/test/sharingBackend.test.ts`, `docs/sharing/*.md`, `.gitignore`, `.env.example`.
- Modified: `tsconfig.json` (include path), `eslint.config.js` (ignore Deno entry file).
- Deferred to Phase 2: Supabase-backed store/storage implementations, frontend "Get Link" UI, artwork/embed/media routes, PNG upload acceptance (POST returns a documented `501` until the Storage layer exists).
