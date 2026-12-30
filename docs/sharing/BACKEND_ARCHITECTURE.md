# Backend Architecture — BinaryFace Studio Share & Embed (Phase 1)

## Components

```
┌─────────────────────────────────────────────────────────────────────┐
│  Client (React / Vite)                                             │
│  ─────────────────────────────────────────────────────────────────  │
│  - Uses API contract (types.ts)                                      │
│  - Will later call /api/v1/artworks from src/services/artworkApi   │
└────────────────────────┬────────────────────────────────────────────┘
                         │ HTTPS (browser fetch)
                         │
┌────────────────────────▼────────────────────────────────────────────┐
│  Supabase Edge Function (Deno) — artworks/index.ts                  │
│  ───────────────────────────────────────────────────────────────────│
│  - No browser UI, no React, pure TypeScript/JavaScript             │
│  - Service-role credential loaded from SUPABASE_SERVICE_ROLE_KEY    │
│  - Never exposed to frontend                                         │
│  - Bypasses Row-Level Security (RLS) on purpose                      │
└────────────────────────┬────────────────────────────────────────────┘
                         │
         ┌───────────────┴────────────────┐
         │                                  │
┌────────▼───────────────┐     ┌────────────▼───────────────┐
│ PostgreSQL (public)    │     │ Supabase Storage bucket    │
│ (Phase 1: schema only) │     │ artworks                   │
│                        │     │ (Phase 2: upload layer)     │
│ - artworks table       │     │                             │
│ - RLS enabled          │     │ Private by default          │
│ - No anon read policy  │     │ Signed URLs for delivery    │
└────────────────────────┘     └─────────────────────────────┘
```

## Data Flow (Current Phase 1)

### GET /artworks/:id (metadata read)
```
Request → Edge Function → Handler routes → (Phase 1: mock stub) → 200/Metadata
```

### POST /artworks (create)
```
Request (multipart: PNG + JSON) → Edge Function →
  1. Validate fields → Reject 400/415/413 on failure
  2. Generate ID (128-bit CSPRNG), hash management secret
  3. Upload PNG to Storage (Phase 2) → get path
  4. INSERT row into artworks (with secret hash, storage_path)
  5. Return: { id, artworkUrl, embedUrl, imageUrl, managementSecret }
```

### PATCH /artworks/:id (update visibility)
```
Request (JSON, x-management-secret header) →
  1. Header → verify against stored hash
  2. If valid: UPDATE row
  3. If invalid: 403 Forbidden (constant-time)
```

### DELETE /artworks/:id (delete / revoke)
```
Request (x-management-secret header) →
  1. Header → verify against stored hash
  2. If valid: UPDATE status='deleted', set deleted_at
  3. If invalid: 403 Forbidden (constant-time)
  4. Future: move PNG to archive bucket
```

## Access Model

| Role | DB Access | Storage Access | Use Case |
|------|-----------|----------------|----------|
| `anon` | **Denied** (RLS policy = 0 matches) | **Denied** | External callers must use the Edge Function |
| `authenticated` | **Denied** (no auth flow yet) | N/A | Unused in V1 |
| Service Role | Full | Full (bucket private) | Edge Functions only |

## Anonymous Ownership Warning

Because Phase 1 does NOT implement authentication:

- The **management secret is the only way to prove ownership**.
- **If lost, the artwork is permanently unmanageable** (no username/password recovery).
- A future **account-linking feature** will allow the secret to be associated with a user account for recovery.

## URLs (Example: production)

| Route | Purpose | Auth |
|-------|---------|------|
| `https://studio.binaryface.com/artwork/abc123xy` | Standalone artwork page | None |
| `https://studio.binaryface.com/embed/abc123xy` | `<iframe>` endpoint, CSP-restricted | None |
| `https://cdn.binaryface.com/abc123xy.png` | Direct image URL | None |

## Phase Boundaries

| Phase | Feature | Status |
|-------|---------|--------|
| 1 | Database schema + RLS policies + API contract + Edge Function skeleton | **Done / Done** |
| 2 | Storage bucket, CORS, file upload validation, PNG delivery | Pending |
| 3 | Frontend `<GetLink />`, QR generator, embed endpoint | Pending |
| 4 | Owner authentication (account linking, password recovery) | Pending |