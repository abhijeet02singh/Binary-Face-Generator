# API Specification — BinaryFace Studio Share & Embed (Phase 1)

## Conventions

- **Base path**: `/functions/v1` (Supabase Edge Functions routing)
- **Content-Type**: `application/json` for responses; `multipart/form-data` for `POST /artworks`
- **Errors**: Uniform envelope `{ "error": { "code", "message", "details?" } }`
- **Success**: Envelope `{ "data": <payload> }`
- **CORS**: Locked to `ALLOWED_ORIGINS` env var (defaults to localhost dev ports)
- **ID format**: 26-char URL-safe base32 (lowercase), 128-bit entropy

---

## Endpoints

### POST `/artworks` — Create artwork

**Authentication**: None (anonymous first).  
**Request**: `multipart/form-data` (Phase 2; Phase 1 returns 501).

| Field | Type | Required | Notes |
|-------|------|----------|-------|
| `mode` | `binary` \| `color-ascii` | ✓ | |
| `title` | string (1–120) | ✓ | |
| `description` | string (0–1000) | | `null` clears |
| `settings` | JSON object | ✓ | Validated per mode (see Settings Validation) |
| `settingsVersion` | positive int | ✓ | Must match `SUPPORTED_SETTINGS_VERSIONS[mode]` |
| `file` | PNG (`image/png`) | ✓ | Max 8 MiB, max 10k px per dimension (Phase 2) |

**Response (201):**
```json
{
  "data": {
    "id": "abc123xy",
    "visibility": "unlisted",
    "artworkUrl": "https://studio.binaryface.com/artwork/abc123xy",
    "embedUrl": "https://studio.binaryface.com/embed/abc123xy",
    "imageUrl": "https://cdn.binaryface.com/abc123xy.png",
    "managementSecret": "kjhgfdsazxcvbnm1234567890"
  }
}
```

**Errors:**
- `400 VALIDATION_ERROR` — missing/invalid fields (details per field)
- `415 UNSUPPORTED_MEDIA_TYPE` — not multipart or file not PNG
- `413 PAYLOAD_TOO_LARGE` — file exceeds limit
- `501 NOT_IMPLEMENTED` — Phase 1 placeholder

---

### GET `/artworks/:id` — Fetch public metadata

**Authentication**: None.  
**Visibility rules**:
- `public` / `unlisted` + `status=active` → 200
- `private` → 404 (indistinguishable from not-found)
- `status=deleted` → 410 (indistinguishable from 404)

**Response (200):**
```json
{
  "data": {
    "id": "abc123xy",
    "title": "My Portrait",
    "description": "A test",
    "mode": "color-ascii",
    "visibility": "unlisted",
    "mimeType": "image/png",
    "width": 1200,
    "height": 1500,
    "settingsVersion": 1,
    "settings": { "density": "high", "charSize": 10 },
    "createdAt": "2026-12-13T10:00:00Z",
    "updatedAt": "2026-12-13T10:00:00Z"
  }
}
```

**Errors:**
- `404 NOT_FOUND` — artwork not found or not visible
- `410 GONE` — artwork deleted (same body as 404)

---

### PATCH `/artworks/:id` — Update metadata

**Authentication**: Header `x-management-secret` (one-time secret from creation).  
**Request**: `application/json`, at least one field.

| Field | Type | Notes |
|-------|------|-------|
| `title` | string (1–120) | |
| `description` | string (0–1000) | `null` clears |
| `visibility` | `unlisted` \| `public` \| `private` | |

**Response (200):**
```json
{
  "data": {
    "id": "abc123xy",
    "title": "Updated Title",
    "description": "Updated",
    "visibility": "public",
    "updatedAt": "2026-12-13T10:05:00Z"
  }
}
```

**Errors:**
- `400 VALIDATION_ERROR` — invalid fields, unknown fields, no fields
- `401 UNAUTHORIZED` — missing header
- `403 FORBIDDEN` — invalid secret (constant-time check)
- `404 NOT_FOUND` — not found / not active
- `501 NOT_IMPLEMENTED` — Phase 1 placeholder

---

### DELETE `/artworks/:id` — Delete / revoke

**Authentication**: Header `x-management-secret`.  
**Response (200):**
```json
{
  "data": {
    "id": "abc123xy",
    "status": "deleted",
    "deletedAt": "2026-12-13T10:05:00Z"
  }
}
```

**Errors:**
- `401 UNAUTHORIZED` — missing header
- `403 FORBIDDEN` — invalid secret (constant-time)
- `404 NOT_FOUND` — not found / not active
- `501 NOT_IMPLEMENTED` — Phase 1 placeholder

---

## Settings Validation (per mode)

### Binary Portrait (mode=`binary`, version 1)
Allowed keys:
```
density, charSize, brightness, contrast, threshold, charSpacing,
opacity, charColor, bgColor, isInverted, quality,
useCustomChars, customChars
```

### Color ASCII (mode=`color-ascii`, version 1)
Allowed keys:
```
mode, density, quality, columnsOverride, charSize, charSpacing,
fontFamily, charset, uniformChar, uniformVisibility, brightness,
contrast, gamma, shadowLift, saturation, colorMode, customColor,
bgColor, threshold, dither
```

**Rules:**
- Unknown keys → `VALIDATION_ERROR`
- JSON scalars only (string, number, boolean, null)
- Arrays of scalars allowed (max 256 items)
- Serialized size ≤ 8 KiB

---

## Error Codes Reference

| Code | HTTP | When |
|------|------|------|
| `VALIDATION_ERROR` | 400 | Any request body/field validation failure |
| `UNSUPPORTED_SETTINGS_VERSION` | 400 | `settingsVersion` not in supported list for mode |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | POST not multipart or file MIME not `image/png` |
| `PAYLOAD_TOO_LARGE` | 413 | File > 8 MiB or dimensions > 10000 px |
| `NOT_FOUND` | 404 | GET: artwork not visible; PATCH/DELETE: not found or inactive |
| `GONE` | 410 | GET on deleted artwork (body same as 404) |
| `UNAUTHORIZED` | 401 | Missing `x-management-secret` on owner op |
| `FORBIDDEN` | 403 | Invalid management secret |
| `NOT_IMPLEMENTED` | 501 | Phase 1 stubs, Phase 2 dependencies |
| `INTERNAL_ERROR` | 500 | Unexpected server failure |

---

## Response Headers

| Header | Value |
|--------|-------|
| `Content-Type` | `application/json; charset=utf-8` |
| `Cache-Control` | `no-store` |
| `Vary` | `Origin` |
| `Access-Control-Allow-Origin` | Matched against `ALLOWED_ORIGINS` |
| `Access-Control-Allow-Methods` | `GET, POST, PATCH, DELETE, OPTIONS` |
| `Access-Control-Allow-Headers` | `Content-Type, x-management-secret` |
| `Access-Control-Max-Age` | `86400` |

---

## Versioning

- `settingsVersion` is per-mode. When a renderer update breaks compatibility,
  a new version is added to `SUPPORTED_SETTINGS_VERSIONS`. Old versions
  remain supported indefinitely (no forced migrations).
- The API itself is versioned by the Edge Function URL path
  (`/functions/v1/artworks`). Breaking changes get `v2`.

---

## Phase 1 Deliverables

| Item | Status |
|------|--------|
| Contract types (`types.ts`) | ✅ |
| Validation logic (`validation.ts`) | ✅ |
| Security helpers (`security.ts`) | ✅ |
| Response/CORS/error helpers | ✅ |
| Handler skeleton with route dispatch | ✅ |
| `GET /artworks/:id` returns contract-compliant mock | ✅ |
| `POST /artworks` returns 501 | ✅ |
| `PATCH /artworks/:id` returns 501 | ✅ |
| `DELETE /artworks/:id` returns 501 | ✅ |
| DB client (`db.ts`) ready for Phase 2 | ✅ |