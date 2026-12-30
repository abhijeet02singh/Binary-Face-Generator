# Gate C.2 — Netlify Backend + Vercel Frontend Deployment Plan

**Date:** 2026-12-18  
**Project:** `C:\Users\ankit\Downloads\project\Binary-Face-Generator`  
**Supabase Project:** `luypvsumoojpedqixyny` (West EU / Ireland)

---

## 1. Final Architecture

- **Frontend (Vercel):** React 19 + Vite SPA (`dist/`), path-based routes (`/`, `/color-ascii`, `/artwork/:id`, `/embed/:id`).
- **Backend APIs (Netlify Functions v2):** Node/esbuild Web-standard `Request`/`Response` functions under `netlify/functions/` (`artworks.ts`, `artwork-media.ts`) routed via `netlify.toml` (`/api/artworks`, `/api/artworks/:id`, `/api/artwork-media/:id`).
- **Database & Storage (Supabase Cloud):** PostgreSQL (`public.artworks` with fail-closed RLS) + private Storage bucket (`artworks`), accessed exclusively server-side from Netlify Functions via `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- **Supabase Edge Functions:** Not used as the production API deployment layer.

---

## 2. Exact Files Changed / Created

| File | Action | Purpose |
|---|---|---|
| `netlify/functions/artworks.ts` | Created | Netlify Function implementing `POST /api/artworks`, `GET /api/artworks/:id`, `PATCH /api/artworks/:id`, and `DELETE /api/artworks/:id` with PNG validation, binary multipart `FormData`, settings validation, and PBKDF2 management-secret verification. |
| `netlify/functions/artwork-media.ts` | Created | Netlify Function implementing `GET /api/artwork-media/:id` with ID validation, active/visibility enforcement, `Cache-Control: no-store`, and `X-Content-Type-Options: nosniff`. |
| `netlify/functions/_shared/cors.ts` | Created | Strict origin allowlist from `process.env.ALLOWED_ORIGINS` (no `*` wildcard). |
| `netlify/functions/_shared/supabase.ts` | Created | Dependency-free server-side PostgREST + Storage REST client using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. |
| `netlify.toml` | Created | Netlify build/functions config and `/api/artworks*`, `/api/artwork-media/*` 200 rewrites. |
| `vercel.json` | Created | Vercel SPA rewrite (`/(.*) -> /index.html`) and `Content-Security-Policy: frame-ancestors *` on `/embed/(.*)`. |
| `tsconfig.json` | Modified | Added `netlify/functions/**/*.ts` to `include`. |
| `netlify/functions/netlifyFunctions.test.ts` | Created | 7 unit tests covering entrypoints, routing, CORS, binary PNG preservation, CRUD, management-secret auth, media streaming, and `vercel.json` SPA/embed config. |

---

## 3. Netlify Function Route Mapping

| Public Route | Netlify Rewrite Target | Methods |
|---|---|---|
| `/api/artworks` | `/.netlify/functions/artworks` | `POST`, `OPTIONS` |
| `/api/artworks/:id` | `/.netlify/functions/artworks/:splat` | `GET`, `PATCH`, `DELETE`, `OPTIONS` |
| `/api/artwork-media/:id` | `/.netlify/functions/artwork-media/:splat` | `GET`, `OPTIONS` |

---

## 4. Vercel Configuration (`vercel.json`)

- **SPA Rewrites:** `/(.*) -> /index.html` ensures direct navigation and browser refresh work for `/`, `/color-ascii`, `/artwork/:id`, and `/embed/:id`.
- **Iframe Embedding:** `/embed/(.*)` sets `Content-Security-Policy: frame-ancestors *` so external websites can embed `/embed/:id` in `<iframe>` elements without being blocked, independent of API CORS.

---

## 5. Required Environment Variables

### Netlify (Server-Side Only)
| Variable | Value / Format | Notes |
|---|---|---|
| `SUPABASE_URL` | `https://luypvsumoojpedqixyny.supabase.co` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | *(secret)* | Server-side only; **never** prefix with `VITE_` |
| `ALLOWED_ORIGINS` | `https://<prod-vercel-domain>,https://<preview-domain>` | Exact comma-separated Vercel origins; no `*` |

### Vercel (Frontend Build-Time)
| Variable | Value / Format | Notes |
|---|---|---|
| `VITE_API_BASE` | `https://<netlify-site-domain>/api` | Used by `src/services/artworkApi.ts` and `resolveMediaUrl()` |

---

## 6. Verification Results (Local)

- `npx tsc --noEmit`: **PASS** (exit code `0`)
- `npm run build`: **PASS** (`dist/index.html` `1.07 kB`, `dist/assets/index-BQw3g40e.css` `28.83 kB`, `dist/assets/index-CI0Qcsm4.js` `342.04 kB`)
- `npx vitest run`: **13 test files passed** (`197 passed | 1 skipped`; skipped: `src/test/engine.test.ts:137` due to `happy-dom` lacking 2D Canvas). **1 test file failed to load:** `src/test/sharingIntegration.test.ts` (`@supabase/supabase-js` not installed; live Supabase/Netlify/Vercel integration tests were **not** executed).

---

## 7. Deployment Sequence

1. **Supabase Database & Storage (from networked shell):**
   ```bash
   npx supabase db push --dry-run --project-ref luypvsumoojpedqixyny
   npx supabase db push --project-ref luypvsumoojpedqixyny
   ```
2. **Netlify Site Setup:**
   - Connect repo or deploy with `netlify.toml` (`functions = "netlify/functions"`).
   - Set server-side env vars: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS` (using exact Vercel production/preview origins).
   - Deploy Netlify site and record `https://<netlify-site-domain>`.
3. **Vercel Frontend Setup:**
   - Set `VITE_API_BASE=https://<netlify-site-domain>/api` in Vercel Project Settings → Environment Variables.
   - Deploy Vercel site (`npm run build`, `dist` output, `vercel.json` rewrites).
   - If the final Vercel domain differs from the initial `ALLOWED_ORIGINS`, update `ALLOWED_ORIGINS` on Netlify and redeploy/reload env.
4. **Live Smoke Verification (Gate E):**
   - Create Binary & Color ASCII artworks → verify `POST /api/artworks`, `GET /api/artworks/:id`, `GET /api/artwork-media/:id`, `/artwork/:id`, `/embed/:id` in external iframe, `PATCH` with valid/invalid secret, `DELETE` revocation, and `410` after deletion.

---

## 8. Rollback Plan

- **Vercel Frontend:** Instant rollback to previous deployment in Vercel Deployments dashboard.
- **Netlify Functions:** Instant rollback to previous deploy in Netlify Deploys dashboard (or revert `ALLOWED_ORIGINS`).
- **Supabase Migrations:** Migrations `20261213090000` and `20261213100000` only add `public.artworks` and the private `artworks` bucket; roll back via a targeted corrective migration if ever needed (never `db reset`).

---

## 9. Remaining Blockers

1. **Cloud Migrations Pending:** `20261213090000` and `20261213100000` have not yet been pushed to `luypvsumoojpedqixyny`.
2. **Platform Provisioning & Secrets:** Netlify (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGINS`) and Vercel (`VITE_API_BASE`) environment variables must be configured on the hosting platforms.
3. **Live End-to-End Tests Not Yet Executed:** Live integration against Supabase + Netlify + Vercel remains unverified until deployment.
