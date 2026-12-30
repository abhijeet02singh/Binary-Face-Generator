# Phase 3 Frontend Implementation

## Overview

This document describes the implementation of the Share & Embed feature (Phase 3) for BinaryFace Studio. It builds on the Phase 1 and Phase 2.1 backend foundations.

## UI Architecture

The Share & Embed feature is integrated into the existing export/share area of BinaryPortrait and Color ASCII studio modules. It provides:

1. **Get Link Dialog** - Creates shareable links for artworks
2. **Public Artwork Page** (`/artwork/:id`) - Displays individual artwork
3. **Embed Page** (`/embed/:id`) - Embedded artwork view for iframe usage
4. **Visibility Management** - Unlisted/Public/Private toggling
5. **Revoke/Delete Sharing** - Permanent revocation of links

## Supported Rendering Modes

| Mode | Shareable | Notes |
|------|-----------|-------|
| `binary` | ✅ Yes | Supported since Phase 1 |
| `color-ascii` | ✅ Yes | Supported since Phase 1 |
| `uniform-character` | ❌ No | Backend validation rejects; Get Link disabled until backend support added |

**Decision**: Feature B (Get Link) is disabled for `uniform-character` mode with a clear explanation until backend migration is completed.

## API Integration

All API calls use the existing `src/services/artworkApi.ts` client:

- `createArtwork(formData)` - Creates artwork, returns management secret
- `getArtwork(id)` - Fetches public metadata
- `updateArtwork(id, input, managementSecret)` - Updates metadata including visibility
- `deleteArtwork(id, managementSecret)` - Revokes sharing

### URL Contract

- **Artwork route**: `/artwork/:id` - Detail page
- **Embed route**: `/embed/:id` - Embedded view
- **Media endpoint**: `/functions/v1/artwork-media/:id` - Controlled PNG delivery
- **API base**: Configured via `VITE_API_BASE` env var (default: `/api/v1`)

**Never** construct public Supabase Storage URLs. All URLs are relative routes resolved against the deployed application origin at runtime.

## Management Secret Handling

- Secret received from creation response
- Stored in component/session memory only
- **Never** stored in localStorage, sessionStorage, URLs, or QR codes
- Sent via `x-management-secret` header for PATCH/DELETE operations
- If secret is lost, owner management cannot be recovered through anonymous mechanism

## Feature A: Get Link Dialog

### Dialog Triggers

- Added to existing ExportPanel as "Get Link" action
- Available in both BinaryStudio and ColorAsciiStudio modules

### Dialog Workflow

1. Obtain currently generated final PNG from canvas
2. Use `exportUtils.downloadCanvasAsPng()` to produce Blob
3. Collect artwork mode (binary/color-ascii only)
4. Collect title and optional description
5. Collect supported settings snapshot
6. Default visibility: `unlisted`
7. Submit via `createArtwork()` with FormData
8. Show loading/error states during submission
9. Display success state with share links after creation

### Success State Display

After successful creation, show:

- Artwork link: `${origin}/artwork/${id}`
- Direct image link: `${origin}/functions/v1/artwork-media/${id}`
- Embed link: `${origin}/embed/${id}`
- QR code for canonical artwork page

### Copy Functionality

Using Clipboard API:

- Copy artwork link
- Copy image link
- Copy embed URL
- Copy iframe HTML

Show success/failure feedback - **do not show success if copy fails**.

### QR Code

- Generated for canonical artwork page URL
- Uses lightweight QR library (e.g., `qrcode`)
- **Never** contains management secret
- Contains only: `${origin}/artwork/${id}`

## Feature B: Public Artwork Page (`/artwork/:id`)

### Data Fetching

- Uses `getArtwork(id)` from API client
- Displays title, mode, visibility
- Fetches controlled media endpoint for image display

### Display Requirements

- Polished responsive layout matching studio aesthetic
- **Never** exposes: management secret, secret hash, internal storage path, private metadata, unsupported settings
- Handles: loading, missing, revoked, and inaccessible states
- Includes "Create Your Own" CTA button
- Accessible semantic markup with appropriate page metadata

### State Handling

| State | Behavior |
|-------|----------|
| Loading | Show spinner skeleton |
| Missing/Deleted | Show "Artwork not found" message |
| Inaccessible (Private without secret) | Show authorization error |
| Active/Unlisted | Display artwork with download link |

## Feature C: Embed Page (`/embed/:id`)

### Requirements

- Fetches allowed artwork metadata only
- Loads controlled image endpoint (`/functions/v1/artwork-media/:id`)
- Displays only the artwork - minimal UI
- Avoids editor navigation and unrelated application UI
- Supports responsive iframe dimensions
- Handles unavailable/deleted artworks gracefully
- **Never** leaks owner credentials

### Iframe Code Example

```html
<iframe src="https://your-app-domain/embed/ARTWORK_ID"
        width="600" height="600"
        loading="lazy"
        style="border:0;max-width:100%;"
        title="BinaryFace artwork"></iframe>
```

Use actual deployment origin at runtime; do not hardcode production domain.

## Feature D: Visibility Management

### Supported Values

- `unlisted` (default) - link-accessible, not confidential
- `public` - discoverable, indexed
- `private` - **NOT exposed as working option** if backend doesn't support anonymous access

### Backend Reality

The current migration enforces `visibility in ('unlisted', 'public', 'private')` but the handler returns `410 Gone` for private artworks when accessed anonymously (no RLS policies for anon). Private is listed in the enum but **not functional** for anonymous owners without the management secret.

### Owner Operations

- Use `updateArtwork(id, payload, managementSecret)` 
- After successful update: refresh displayed state, show feedback
- UI reflects actual server state

## Feature E: Revoke/Delete Sharing

### Workflow

1. Ask for confirmation before revocation
2. Require current management secret
3. Call existing `deleteArtwork(id, managementSecret)` API
4. Handle authorization and server errors
5. Update UI after success
6. Prevent further sharing actions for revoked artwork

### Confirmation Message

"Revoke sharing for this artwork? This will permanently delete the artwork and make all existing links inaccessible."

### Post-Revocation

- Artwork status changes to `deleted`
- All share links become invalid
- UI shows "Sharing revoked" message
- **Do not** promise deletion of screenshots, downloaded copies, or third-party cached copies

## Uniform Character Mode

The current database migration only supports `binary` and `color-ascii` in the mode check:

```sql
mode text not null check (mode in ('binary', 'color-ascii'))
```

However, the type definitions include `uniform-character`. The frontend must **not** silently allow this mode.

**Implementation Choice B**: Disable Get Link for Uniform Character with a clear explanation until backend support is complete. Do not falsely claim all three modes are shareable.

## Known Limitations

1. `uniform-character` mode not shareable until backend migration
2. Private visibility not functional without management secret and proper backend auth
3. No public gallery or discoverability beyond direct links
4. No social features (likes, comments, sharing to external platforms)
5. Management secret loss = irreversible loss of owner controls

## Test Commands

```bash
# Run all tests
npm test

# Run lint
npm run lint

# Type check
npx tsc --noEmit

# Build
npm run build
```