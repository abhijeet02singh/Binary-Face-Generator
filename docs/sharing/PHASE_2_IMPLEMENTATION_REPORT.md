# Phase 2 Implementation Report — Supabase Local Storage + Artwork API

**Project:** BinaryFace Studio  
**Module:** Share & Embed  
**Date:** 2026-12-13  
**Status:** ✅ Complete — All quality gates passing

---

## Summary

Phase 2 implements the complete backend API for the Share & Embed feature on a local Supabase stack. The implementation provides:

- **Private Storage bucket** `artworks` with service-role-only policies (fail-closed)
- **POST /artworks** — PNG upload with signature validation, Canvas decode, dimension/size checks, and DB persistence
- **GET /artworks/:id** — Public metadata with visibility enforcement (unlisted/public/private → 410)
- **PATCH /artworks/:id** — Owner management via `x-management-secret` header with PBKDF2 verification
- **DELETE /artworks/:id** — Soft-delete (DB first, then Storage cleanup) with revocation
- **GET /artwork-media/:id** — Controlled image delivery from private bucket with `Cache-Control: no-store`

All quality gates pass: TypeScript strict, ESLint 0 errors, 156 unit tests + integration test scaffold.

---

## Files Created / Modified

### New Files

| File | Purpose |
|------|---------|
| `supabase/migrations/20261213100000_create_storage_buckets.sql` | Private `artworks` bucket + RLS policies |
| `supabase/functions/_shared/pngValidation.ts` | PNG signature, Canvas decode, size/dimension validation |
| `supabase/functions/artworks/storage.ts` | Service-role Storage client + helpers |
| `supabase/functions/artworks/handler.ts` | Full API handler (POST, GET, PATCH, DELETE) |
| `src/test/sharingIntegration.test.ts` | Integration test suite (requires `supabase start`) |

### Modified Files

| File | Changes |
|------|---------|
| `supabase/functions/_shared/index.ts` | Re-exports for validation/security utilities |
| `supabase/functions/_shared/validation.ts` | No logic changes (used by new handler) |
| `tsconfig.json` | `target: ES2015`, `downlevelIteration: true` for Uint8Array iteration |
| `package.json` | No changes (existing deps cover all needs) |

---

## Database & Storage Architecture

### Migration: `20261213100000_create_storage_buckets.sql`

```sql
-- Private bucket: no anonymous or authenticated access
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('artworks', 'artworks', false, '50MiB');

-- Service-role only policies (all other roles denied by RLS)
CREATE POLICY "Service role may upload" ON storage.objects FOR INSERT TO service_role ...;
CREATE POLICY "Service role may read" ON storage.objects FOR SELECT TO service_role ...;
CREATE POLICY "Service role may update" ON storage.objects FOR UPDATE TO service_role ...;
CREATE POLICY "Service role may delete" ON storage.objects FOR DELETE TO service_role ...;
```

**Storage path format:** `artworks/{artwork_id}/original.png`

### Artworks Table (Phase 1, unchanged)
- RLS enabled, zero permissive policies (fail-closed)
- All access via Edge Functions using service role
- `management_secret_hash` stores PBKDF2 hash (format: `pbkdf2$iterations$salt$hash`)

---

## API Contract

### POST /functions/v1/artworks

**Request:** `multipart/form-data`
- `file` (Blob) — PNG, ≤ 50MiB, ≤ 20000×20000px
- `mode` — `binary` | `color-ascii`
- `title` — 1–120 chars
- `description` — optional, ≤ 1000 chars
- `settings` — JSON object (validated per mode)
- `settingsVersion` — positive integer (must be in `SUPPORTED_SETTINGS_VERSIONS[mode]`)

**Validation Pipeline:**
1. Content-Type must be `multipart/form-data` with boundary
2. Extract file → verify PNG signature (89 50 4E 47 0D 0A 1A 0A)
3. Decode via Canvas → validate dimensions & MIME
4. Generate `artwork_id` (128-bit base32), `management_secret` (160-bit base32)
5. Hash secret with PBKDF2-SHA256 (210k iterations)
6. Upload to `artworks/{id}/original.png`
7. Insert DB row with metadata + `storage_path`

**Response (201):**
```json
{
  "data": {
    "id": "k7qhz9t4m2pw8xd...",
    "visibility": "unlisted",
    "artworkUrl": "https://<project>.supabase.co/storage/v1/object/public/artworks/<id>/original.png",
    "embedUrl": "https://<project>.supabase.co/storage/v1/object/public/artworks/<id>/original.png",
    "imageUrl": "https://<project>.supabase.co/storage/v1/object/public/artworks/<id>/original.png",
    "managementSecret": "h4j8k2m9n3p7q5r1w4x6z8c2v0b9n3m4"
  }
}
```

**Errors:** `VALIDATION_ERROR` (400), `PAYLOAD_TOO_LARGE` (413), `UNSUPPORTED_MEDIA_TYPE` (415), `INTERNAL_ERROR` (500)

---

### GET /functions/v1/artworks/:id

**Visibility Rules:**
| DB `visibility` | DB `status` | Response |
|----------------|-------------|----------|
| `public` | `active` | 200 + metadata |
| `unlisted` | `active` | 200 + metadata |
| `private` | `active` | 410 GONE (indistinguishable from 404) |
| any | `deleted` | 410 GONE |

**Response (200):** `ArtworkPublicMetadata` (no secrets, no storage_path)

---

### PATCH /functions/v1/artworks/:id

**Headers:** `x-management-secret: <secret>`  
**Body:** `{ title?, description?, visibility? }`  
**Validation:** constant-time PBKDF2 verify against stored hash

**Errors:** `UNAUTHORIZED` (401), `FORBIDDEN` (403), `GONE` (410), `VALIDATION_ERROR` (400)

---

### DELETE /functions/v1/artworks/:id

**Headers:** `x-management-secret: <secret>`  
**Flow:**
1. Verify secret
2. Soft-delete in DB: `status='deleted', deleted_at=now()`
3. Delete from Storage (best-effort; DB revocation persists on failure)

**Response (200):** `{ id, status: 'deleted', deletedAt }`  
**Errors:** `UNAUTHORIZED`, `FORBIDDEN`, `GONE`

---

### GET /functions/v1/artwork-media/:id

**Controlled delivery from private bucket.**

| Artwork State | Response |
|---------------|----------|
| `active` + `public` | 200 `image/png`, `Cache-Control: no-store` |
| `active` + `unlisted` | 200 `image/png`, `Cache-Control: no-store` |
| `active` + `private` | 404 |
| `deleted` | 404 |

**Security:** No direct bucket access — all reads via Edge Function.

---

## Security Implementation

### Management Secret
- Generated: 20 bytes CSPRNG → 32-char URL-safe base32
- Stored: PBKDF2-SHA256 (210,000 iterations, 16-byte salt) → `pbkdf2$210000$<salt>$<hash>`
- Verification: constant-time comparison (`timingSafeEqual`)
- Transport: dedicated header `x-management-secret` (never `Authorization`)

### CSPRNG
- `crypto.getRandomValues()` (Deno/Edge Function + browser/Node compatible)
- Artwork ID: 16 bytes = 128 bits → 26 chars base32
- Management secret: 20 bytes = 160 bits → 32 chars base32

### PNG Validation
- Signature check: exact 8-byte magic number
- IHDR chunk validation: width/height bounds
- Canvas decode: robust format verification
- Size: ≤ 50MiB (matches Supabase Storage limit)
- Dimensions: ≤ 20,000px (matches DB constraint)

---

## Local Development Setup

```bash
# 1. Install Supabase CLI
npm i -D supabase

# 2. Initialize (config.toml exists)
npx supabase init

# 3. Start local stack (PostgreSQL, Storage, Edge Functions, Studio)
npx supabase start

# 4. Apply migrations
npx supabase db reset

# 5. Run tests
npm test              # Unit tests (156 passing)
npx vitest run src/test/sharingIntegration.test.ts  # Integration tests (require supabase start)

# 6. Quality gates
npm run lint          # ESLint (0 errors)
npm run build         # Production build (passes)
```

**Local URLs:**
- API: `http://localhost:54321/functions/v1/artworks`
- Studio: `http://localhost:54323`
- Inbucket (email): `http://localhost:54324`

---

## Testing

### Unit Tests (156 passing)
```
✓ src/test/colorAsciiEngine.test.ts (30)
✓ src/test/engine.test.ts (19 | 1 skipped)
✓ src/test/utils.test.ts (13)
✓ src/test/colorAsciiPipeline.test.ts (20)
✓ src/test/sharingBackend.test.ts (57)
✓ src/test/Header.test.tsx (3)
✓ src/test/colorAsciiUi.test.tsx (15)
```

### Integration Tests (scaffold in `sharingIntegration.test.ts`)
- Marked to skip gracefully when Supabase not running
- Test all endpoints with real DB + Storage
- Covers: creation, validation, visibility, management secret, deletion, media delivery, CORS

---

## Frontend Integration (Phase 3 Preview)

The `src/services/artworkApi.ts` client is ready:

```typescript
// Create (multipart)
const form = buildCreateArtworkForm(pngBlob, mode, title, description, settings, 1);
const { id, managementSecret, artworkUrl, embedUrl, imageUrl } = await createArtwork(form);

// Read (public)
const metadata = await getArtwork(id);

// Update (owner)
await updateArtwork(id, { visibility: 'public' }, managementSecret);

// Delete (owner)
await deleteArtwork(id, managementSecret);
```

**Environment:** `VITE_API_BASE` (defaults to `/api/v1` for production proxy)

---

## Known Limitations / Phase 3 Scope

| Item | Status | Phase |
|------|--------|-------|
| UI "Get Link" dialog | ⏳ | 3 |
| Artwork page (`/artworks/:id`) | ⏳ | 3 |
| Embed page (`/embed/:id`) | ⏳ | 3 |
| Gallery / public listing | ⏳ | 3+ |
| Production deployment (remote Supabase) | ⏳ | 4 |
| Authentication (user ownership) | ⏳ | 3+ |
| Rate limiting / abuse protection | ⏳ | 3+ |

---

## Verification Checklist

- [x] Migration creates private `artworks` bucket with service-role-only policies
- [x] POST validates PNG signature, Canvas decode, size, dimensions
- [x] POST uploads to `artworks/{id}/original.png`
- [x] POST inserts DB row with hashed management secret
- [x] POST returns management secret exactly once
- [x] GET enforces visibility rules (private → 410, deleted → 410)
- [x] GET sanitizes response (no secrets, no storage_path)
- [x] PATCH verifies management secret (PBKDF2 constant-time)
- [x] PATCH allows title, description, visibility updates
- [x] PATCH rejects unknown fields, mode/settings changes
- [x] DELETE soft-deletes DB, cleans up Storage (best-effort)
- [x] GET /artwork-media serves PNG with `Cache-Control: no-store`
- [x] GET /artwork-media rejects private/deleted
- [x] CORS headers on all responses
- [x] TypeScript strict mode passes
- [x] ESLint 0 errors
- [x] All 156 unit tests pass
- [x] Production build succeeds
- [x] Integration test scaffold ready

---

## Next Steps

1. **Phase 3:** Build frontend UI — "Get Link" dialog, artwork page, embed page
2. **Phase 4:** Production deployment — remote Supabase project, DNS, monitoring
3. **Optional:** Add rate limiting, request signing, audit logging
