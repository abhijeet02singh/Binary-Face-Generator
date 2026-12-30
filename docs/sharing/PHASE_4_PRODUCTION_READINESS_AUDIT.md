# Phase 4 Production Readiness Audit — BinaryFace Studio Share & Embed

## Executive Summary

A thorough read-only audit and actual code/test inspection of BinaryFace Studio's Share & Embed feature has revealed critical build blockers that must be resolved before any production deployment can be considered.

While the backend architecture (Deno Edge Functions, Supabase Storage, PostgreSQL RLS with fail-closed RLS policies, and crypto-secure management secret hashing) is exceptionally well-designed and tested, the frontend implementation introduces uninstalled dependencies (`@radix-ui/react-dialog`, `@radix-ui/react-clipboard`), missing modules, and invalid JSX syntax that currently block TypeScript compilation and production builds.

---

## Stage 1 — Evidence Audit & Resolution of Evidence Gaps

### 1. ExportPanel.tsx & `buildCreateArtworkForm()`

- **Actual Code Location**: `src/components/ExportPanel.tsx` and `src/services/artworkApi.ts`
- **Inspection Finding**: `buildCreateArtworkForm()` correctly accepts a `Blob` (`pngBlob: Blob`) and appends it to FormData as `file`, with filename `'artwork.png'`. There is no string placeholder in the helper function itself.
- **Evidence Gap Identified**: In the temporary edit made during component assembly (`ExportPanel.tsx` lines 183-190), a placeholder string (`'placeholder.png'`) was inserted into the form submission event handler instead of calling `downloadCanvasAsPng()` or capturing the actual canvas Blob. This is a critical build/functional defect.

### 2. API_BASE and VITE_API_BASE Configuration

- **Actual Code Location**: `src/features/sharing/types/sharing.ts`
- **Inspection Finding**: `API_BASE` is correctly defined as `(import.meta.env?.VITE_API_BASE || '/api/v1')`. Relative routes are used throughout `artworkApi.ts`.
- **Evidence Gap Identified**: No proxy is configured in `vite.config.ts` for `/api/v1` during local Vite dev server execution (`npm run dev`), which means local frontend calls to `/api/v1/artworks` would fail with 404 unless Vite proxy rules are added or `VITE_API_BASE` points directly to Supabase local functions (`http://localhost:54321/functions/v1`).

### 3. PNG Validation & Resource Protection

- **Actual Code Location**: `supabase/functions/_shared/pngValidation.ts`
- **Inspection Finding**: The PNG validation pipeline is rigorous:
  - Size check ($\le 50\text{ MiB}$)
  - Magic number header check (`89 50 4E 47 0D 0A 1A 0A`)
  - IHDR chunk validation (width and height between 1 and 20,000 px)
  - Canvas-based decoding (`extractPngDimensions()`) ensuring the file is fully decodable as an image
- **Evidence Gap Identified**: None. Backend PNG resource protection is fully implemented and robustly tested by `sharingIntegration.test.ts`.

---

## Stage 2 — Backend Security Audit

### 1. Database Migrations & RLS

- **Migration**: `supabase/migrations/20261213090000_create_artworks.sql`
- **Security Posture**: Excellent.
  - RLS enabled on `public.artworks`
  - Explicit `REVOKE ALL ON public.artworks FROM anon, authenticated;`
  - Intentionally zero permissive RLS policies for client roles. All database reads and writes flow exclusively through trusted Deno Edge Functions using the Supabase service role.
  - Fail-closed design: even a leaked anon key grants zero database rows.

### 2. Management Secret Hashing & Verification

- **Implementation**: `supabase/functions/_shared/security.ts`
- **Security Posture**: Excellent.
  - Generates 32-character url-safe base32 secrets
  - Stores **only** a salted hash in the database (`management_secret_hash`)
  - Format: `scrypt$<salt>$<hash>` with timing-safe comparison (`timingSafeEqual`)
  - Never logged, never stored in client persistence (localStorage/sessionStorage), never put in URLs or QR codes.

### 3. Edge Function Authentication & Authorization

- **Implementation**: `supabase/functions/artworks/handler.ts`
- **Security Posture**: Robust.
  - `POST /artworks`: Anonymous ingest (validated via strict PNG checks)
  - `GET /artworks/:id`: Public metadata retrieval (sanitized to exclude secrets, hashes, and storage paths)
  - `PATCH /artworks/:id` & `DELETE /artworks/:id`: Requires valid `x-management-secret` header matching the stored hash.

---

## Stage 3 — PNG Resource Protection & Pixel Budget

### 1. Limits Enforced

- **File Size**: $\le 50\text{ MiB}$
- **Dimensions**: $1 \text{ to } 20,000\text{ px}$ width and height
- **Practical Pixel Budget**: Recommended max $300,000,000\text{ pixels}$ (e.g., $17,320 \times 17,320\text{ px}$) to prevent memory exhaustion in Deno Edge Functions during canvas decode.

---

## Stage 4 — Production Configuration & Deployment Plan

Documentation created:
- `docs/sharing/PHASE_4_PRODUCTION_READINESS_AUDIT.md` (this file)
- `docs/sharing/PHASE_4_SECURITY_CHECKLIST.md`
- `docs/sharing/PHASE_4_DEPLOYMENT_PLAN.md`
- `docs/sharing/PHASE_4_SMOKE_TEST_PLAN.md`
- `docs/sharing/PHASE_4_REMEDIATION_LOG.md`

---

## Final Verdict — Phase 4

**NOT READY**

### Primary Blockers:
1. **Missing npm packages**: `@radix-ui/react-dialog` and `@radix-ui/react-clipboard` are imported in `ExportPanel.tsx` and `GetLinkDialog.tsx` but are not installed in `package.json`.
2. **TypeScript compilation failures**: 60+ compilation errors due to missing modules, unused variables, and JSX type mismatches.
3. **Placeholder file in form submission**: `ExportPanel.tsx` line 191 appends `'placeholder.png'` instead of capturing the canvas Blob from `downloadCanvasAsPng()`.

### Remediation Path:
Before production deployment can be approved:
1. Install required Radix UI packages (`@radix-ui/react-dialog`, `@radix-ui/react-clipboard`).
2. Fix `ExportPanel.tsx` submission logic to capture the actual canvas Blob (`downloadCanvasAsPng()`).
3. Resolve all TypeScript compilation errors (`npx tsc --noEmit` must pass with 0 errors).
4. Run `npm run build` successfully.
5. Execute the `PHASE_4_SMOKE_TEST_PLAN.md` against local Supabase.

*Audit complete — Phase 4 verdict is NOT READY.*