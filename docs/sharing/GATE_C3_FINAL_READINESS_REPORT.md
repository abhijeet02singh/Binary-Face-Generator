# Gate C.3 — Final Netlify/Vercel Pre-Deployment Readiness Report

**Date:** 2026-12-18  
**Project:** `C:\Users\ankit\Downloads\project\Binary-Face-Generator`  
**Supabase Project Ref:** `luypvsumoojpedqixyny`  
**Architecture:** Vercel (Frontend) + Netlify Functions v2 (Backend API) + Supabase Cloud (PostgreSQL & Private Storage)

---

## 1. Verified Components

1. **Netlify Routing (`netlify.toml`, `netlify/functions/artworks.ts`, `netlify/functions/artwork-media.ts`):**
   - `netlify.toml` maps `/api/artworks` → `/.netlify/functions/artworks` (`200`), `/api/artworks/*` → `/.netlify/functions/artworks/:splat` (`200`), and `/api/artwork-media/*` → `/.netlify/functions/artwork-media/:splat` (`200`).
   - Both Netlify Functions v2 handlers inspect `new URL(request.url).pathname`, matching both `/api/...` and `/.netlify/functions/...` paths:
     - `POST /api/artworks` (`201`)
     - `GET /api/artworks/:id` (`200` / `410` / `404`)
     - `PATCH /api/artworks/:id` (`200` / `401` / `403` / `410`)
     - `DELETE /api/artworks/:id` (`200` / `401` / `403` / `410`)
     - `GET /api/artwork-media/:id` (`200` / `410` / `404`)
     - `OPTIONS` preflight (`204`)
2. **Supabase Security (`netlify/functions/_shared/supabase.ts` & `dist/`):**
   - `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are read exclusively from `process.env` inside `netlify/functions/_shared/supabase.ts`.
   - Read-only scan of `src/` and `dist/` confirmed **zero** occurrences of `SUPABASE_SERVICE_ROLE_KEY` or `VITE_SUPABASE_SERVICE_ROLE_KEY` in frontend source or production bundle (only a hardcoded local-Supabase demo JWT exists in the stale `src/test/sharingIntegration.test.ts:16`).
   - `GET /api/artworks/:id` and `GET /api/artwork-media/:id` enforce `status === 'active'` and `visibility !== 'private'` (returning `410 GONE` otherwise).
   - `PATCH` and `DELETE` verify `x-management-secret` via constant-time PBKDF2 (`verifyManagementSecret`).
   - Caught exceptions return generic `internalErrorResponse` (`"Internal server error."`) without leaking credentials, hashes, or database details.
3. **Iframe & CORS (`vercel.json`, `netlify/functions/_shared/cors.ts`):**
   - `vercel.json` applies `Content-Security-Policy: frame-ancestors *` **only** to `/embed/(.*)`, leaving `/artwork/:id` and Studio routes un-whitelisted for external framing.
   - `netlify/functions/_shared/cors.ts` reads `process.env.ALLOWED_ORIGINS`, explicitly strips `*`, omits `Access-Control-Allow-Origin` for disallowed origins, sets `Vary: Origin`, and handles `OPTIONS` with `204`.
4. **Frontend API Contract (`src/services/artworkApi.ts`, `src/features/sharing/types/sharing.ts`):**
   - Collection (`${API_BASE}/artworks`) and item (`${API_BASE}/artworks/${encodeURIComponent(id)}`) URLs are properly encoded.
   - `resolveMediaUrl()` resolves `/api/artwork-media/:id` against `new URL(API_BASE).origin`.
   - `ArtworkApiError.fromResponse()` parses structured `{ error: { code, message, details } }` envelopes cleanly.
5. **Test Integrity (`src/test/sharingIntegration.test.ts`):**
   - **Root Cause:** `src/test/sharingIntegration.test.ts` is both a **stale Phase 2 local-Supabase integration test** (hardcoded `http://localhost:54321/functions/v1/artworks`) and has a **genuine missing dependency** (`@supabase/supabase-js` is not listed in `package.json`).

---

## 2. Findings (Classified P0 / P1 / P2)

| Severity | Finding | Location | Recommendation |
|---|---|---|---|
| **P0** | *None* | — | No critical code blockers remain. |
| **P1** | *None* | — | No high-severity code blockers remain. |
| **P2** | `VITE_API_BASE` trailing slash sensitivity | `src/services/artworkApi.ts:53,65,81,100` | Configure `VITE_API_BASE` without a trailing slash (`https://<netlify-site>/api`, not `.../api/`). |
| **P2** | Optional `frame-ancestors 'self'` on non-embed pages | `vercel.json` | Currently `/embed/(.*)` has `frame-ancestors *`; optionally add `X-Frame-Options: SAMEORIGIN` to non-embed routes if strict clickjacking protection is desired on `/artwork/:id`. |
| **P2** | Stale local integration test (`sharingIntegration.test.ts`) | `src/test/sharingIntegration.test.ts`, `package.json` | Replace or update after live Netlify/Vercel/Supabase deployment during Gate E verification. |

---

## 3. Exact Files Inspected

- `netlify.toml`
- `vercel.json`
- `netlify/functions/artworks.ts`
- `netlify/functions/artwork-media.ts`
- `netlify/functions/_shared/cors.ts`
- `netlify/functions/_shared/supabase.ts`
- `src/services/artworkApi.ts`
- `src/features/sharing/types/sharing.ts`
- `src/test/sharingIntegration.test.ts`
- `package.json`
- `dist/` (recursive scan for `SUPABASE_SERVICE_ROLE_KEY` / `VITE_SUPABASE_SERVICE_ROLE_KEY`)

---

## 4. Tests Executed & Results

- **Security scan (`src/` and `dist/`):** `Get-ChildItem -Path src,dist -Recurse -File | Select-String -Pattern "SUPABASE_SERVICE_ROLE_KEY|VITE_SUPABASE_SERVICE_ROLE_KEY"` → **0 matches** in `dist/` and application `src/` (2 matches only in `src/test/sharingIntegration.test.ts` local demo constant).
- **Prior Gate C.2 test suite (`npx tsc --noEmit`, `npm run build`, `npx vitest run`):** No code changes occurred after Gate C.2 (`tsc` exit `0`, `build` exit `0`, `13/14` test files / `197 passed | 1 skipped`; `sharingIntegration.test.ts` failed to load due to missing `@supabase/supabase-js`).

---

## 5. Remaining Deployment Blockers (Operational)

1. Push database migrations (`20261213090000`, `20261213100000`) to `luypvsumoojpedqixyny`.
2. Deploy Netlify Functions and configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `ALLOWED_ORIGINS`.
3. Deploy Vercel frontend with `VITE_API_BASE=https://<netlify-site-domain>/api` (no trailing slash).
4. Execute live Gate E smoke tests against the deployed endpoints.

---

## 6. Production-Mutation Confirmation

Confirmed read-only verification: **no** `supabase db push`, **no** Netlify or Vercel deployment, **no** environment/secret changes, **no** dependency installs, **no** remote database/Storage mutations, and **no** Git commits/pushes were performed.
