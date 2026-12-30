# Gate B.2 Remediation Report — BinaryFace Studio Share & Embed

**Date:** 2026-12-18  
**Project:** `luypvsumoojpedqixyny` (West EU / Ireland)  
**Status:** Local remediation complete — awaiting explicit deployment approval (Gate C/D)

---

## 1. Exact Files Changed

| File | Change Type | Summary |
|---|---|---|
| `src/App.tsx` | Modified | Switched from hash-based routing (`#/artwork/:id`) to canonical path-based routing (`window.location.pathname` + `popstate` + `history.pushState`) with legacy hash fallback (`#/artwork/:id`, `#/embed/:id`). |
| `src/services/artworkApi.ts` | Modified | Added `resolveAppUrl()` and `resolveMediaUrl()` so media routes resolve against `VITE_API_BASE` origin when configured as an absolute URL. |
| `src/features/sharing/GetLinkDialog.tsx` | Modified | Updated `imageUrl` resolution (line 238) to use `resolveMediaUrl(response.imageUrl)`. |
| `src/pages/ArtworkPage.tsx` | Modified | Fixed `getImageUrl()` / `getArtworkUrl()` to use `resolveMediaUrl()` / `resolveAppUrl()` with ID fallbacks, fixed `404 \|\| 410` operator precedence, added `Create Your Own` CTA link. |
| `src/pages/EmbedPage.tsx` | Modified | Fixed `getImageUrl()` to use `resolveMediaUrl()` with ID fallback; wrapped loading skeleton in a `relative` container. |
| `supabase/functions/_shared/types.ts` | Modified | Added `artworkUrl`, `embedUrl`, and `imageUrl` to `ArtworkPublicMetadata`. |
| `supabase/functions/_shared/validation.ts` | Modified | Updated `sanitizeArtworkMetadata()` to include `artworkUrl`, `embedUrl`, and `imageUrl`. |
| `supabase/functions/_shared/cors.ts` | Modified | Updated `allowedOrigins()` to read `Deno.env.get('ALLOWED_ORIGINS')` with `globalThis.env` fallback for Vitest. |
| `supabase/functions/_shared/responses.ts` | Modified | Added optional `extraHeaders` parameter to `jsonResponse()`, `notFoundResponse()`, `goneResponse()`, and `internalErrorResponse()`. |
| `supabase/functions/artwork-media/handler.ts` | Modified | Added `.ts` extensions on relative imports, updated `ID_REGEX` to `/^[a-z2-7]{8,32}$/`, accepted optional `/functions/v1` prefix, passed `cors(origin)` to `goneResponse` and `internalErrorResponse`. |
| `supabase/functions/artwork-media/index.ts` | Modified | Updated import to `./handler.ts` and added `Deno.serve(handler)` entrypoint. |
| `supabase/functions/artworks/index.ts` | Modified | Added `Deno.serve(handler)` entrypoint. |
| `supabase/functions/artworks/handler.ts` | Modified | Updated ID regex to `/^[a-z2-7]{8,32}$/` (GET, PATCH, DELETE) and passed `cors(origin)` to `jsonResponse`, `goneResponse`, and `internalErrorResponse`. |
| `supabase/migrations/20261213100000_create_storage_buckets.sql` | Modified | Fixed `file_size_limit` from `'50MiB'` to `52428800` (`bigint`) and `storage.foldername(name)` comparisons to `(storage.foldername(name))[1] = 'artworks'`. |
| `src/pages/ArtworkPage.test.tsx` | Modified | Replaced inline-only tests with `@testing-library/react` component render tests and fixed `ID_REGEX` `'7'` test case. |
| `src/pages/EmbedPage.test.tsx` | Modified | Replaced inline-only tests with `@testing-library/react` component render tests. |
| `src/App.test.tsx` | Modified | Added `parseRoute()` unit tests and `<App />` render tests for `/`, `/artwork/:id`, and `/embed/:id`. |
| `supabase/functions/artwork-media/handler.test.ts` | Modified | Updated `.ts` mock paths, added base32 `'7'` ID test and `410` CORS header check. |

---

## 2. Defects Fixed

1. **Routing consistency:** `App.tsx` now uses path-based routing (`/artwork/:id`, `/embed/:id`), matching `artworks/handler.ts`, `GetLinkDialog.tsx`, QR payloads, and iframe `src` URLs.
2. **Metadata & URL resolution:** `sanitizeArtworkMetadata()` now returns `artworkUrl`, `embedUrl`, and `imageUrl`, and `ArtworkPage`, `EmbedPage`, and `GetLinkDialog` resolve media URLs via `resolveMediaUrl()` against the configured `VITE_API_BASE` origin.
3. **Migration 2 SQL:** `file_size_limit` changed to `52428800` (`bigint`) and `storage.foldername(name)` changed to `(storage.foldername(name))[1] = 'artworks'` (`text[]` indexing), preserving the private `artworks` bucket and service-role-only policies. Remote migration status remains pending (`Not applied` per prior CLI check; network unavailable in sandbox).
4. **Artwork Media Edge Function:** Added `.ts` relative imports and `Deno.serve(handler)` in `index.ts` (and `artworks/index.ts`), preserved `deleted`/`private`/`active` checks, and returned `image/png` with `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
5. **CORS:** `cors.ts` now reads `Deno.env.get('ALLOWED_ORIGINS')`, and `responses.ts` / handlers pass `cors(origin)` on success (`200`/`201`) and error (`410`/`500`) responses. No wildcard production origins were introduced.
6. **ID validation:** Updated `ID_REGEX` in `artworks/handler.ts` and `artwork-media/handler.ts` to `/^[a-z2-7]{8,32}$/`, matching `BASE32_ALPHABET` in `_shared/security.ts`.
7. **Tests:** Fixed the failing `ArtworkPage.test.tsx` case and added real React Testing Library render tests for `ArtworkPage`, `EmbedPage`, and `App`.

---

## 3. Verification Results

- **`npx tsc --noEmit`:** **PASS** (exit code `0`; `tsconfig.json` excludes `src/test/sharingIntegration.test.ts` which requires `@supabase/supabase-js`).
- **`npm run build` (`tsc -b && vite build`):** **PASS** (exit code `0`; `dist/index.html` `1.07 kB`, `dist/assets/index-BQw3g40e.css` `28.83 kB`, `dist/assets/index-CI0Qcsm4.js` `342.04 kB`).
- **`npx vitest run`:**
  - **11 test files passed:** `181 passed | 1 skipped` (`182` tests executed).
    - `supabase/functions/artwork-media/handler.test.ts`: 10 passed
    - `src/pages/ArtworkPage.test.tsx`: 5 passed
    - `src/pages/EmbedPage.test.tsx`: 2 passed
    - `src/App.test.tsx`: 8 passed
    - `src/test/sharingBackend.test.ts`: 57 passed
    - `src/test/colorAsciiEngine.test.ts`: 30 passed
    - `src/test/colorAsciiPipeline.test.ts`: 20 passed
    - `src/test/colorAsciiUi.test.tsx`: 15 passed
    - `src/test/utils.test.ts`: 13 passed
    - `src/test/Header.test.tsx`: 3 passed
    - `src/test/engine.test.ts`: 19 passed | **1 skipped** (`it.skipIf(!has2D)` at line 137 — `happy-dom` lacks a 2D Canvas context).
  - **1 test file failed to load:** `src/test/sharingIntegration.test.ts` (`Failed to resolve import "@supabase/supabase-js"` — dependency not installed and network unavailable in sandbox). Integration tests against live/local Supabase were **not** executed.

---

## 4. Remaining Blockers (Before Production Use)

1. **Cloud Migration & Function Deployment:** Migrations (`20261213090000`, `20261213100000`) and Edge Functions (`artworks`, `artwork-media`) have not been deployed to `luypvsumoojpedqixyny`.
2. **Production Environment Configuration:** `ALLOWED_ORIGINS` must be set in Supabase Edge Function secrets, and `VITE_API_BASE` (`https://luypvsumoojpedqixyny.supabase.co/functions/v1`) must be set in the frontend build environment.
3. **SPA Host Rewrite:** The static frontend host must rewrite `/artwork/*`, `/embed/*`, and `/color-ascii` to `/index.html` so direct page loads and refreshes work in production.
4. **Live End-to-End Verification:** Full create → artwork page → embed → media PNG → invalid/deleted/private → revoke workflow must be executed against the deployed Cloud project after Gate D.

---

## 5. Exact Cloud Deployment Commands (For Gate C/D Approval)

```bash
# 1. Verify linked project and pending migrations
npx supabase migration list --remote --project-ref luypvsumoojpedqixyny

# 2. Push database migrations to Cloud
npx supabase db push --project-ref luypvsumoojpedqixyny

# 3. Set production CORS origins (replace with exact deployed frontend origin)
npx supabase secrets set ALLOWED_ORIGINS="https://your-production-domain" --project-ref luypvsumoojpedqixyny

# 4. Deploy both Edge Functions
npx supabase functions deploy artworks --project-ref luypvsumoojpedqixyny --no-verify-jwt
npx supabase functions deploy artwork-media --project-ref luypvsumoojpedqixyny --no-verify-jwt

# 5. Build frontend with Cloud Edge Function base URL
# (PowerShell)
$env:VITE_API_BASE="https://luypvsumoojpedqixyny.supabase.co/functions/v1"; npm run build
```
