# Phase 4 Deployment Plan — BinaryFace Studio Share & Embed

## Overview

This deployment plan prepares the Share & Embed infrastructure for production. **No deployment will occur without explicit approval.** All configuration is documented for environment setup.

### Production Configuration Checklist

| Item | Development Value | Production Required | Action |
|------|------------------|--------------------|--------|
| `VITE_API_BASE` | `/api/v1` (default) | `https://<prod-project>.supabase.co/functions/v1` | Set env var at build time |
| Supabase project | Development project | New or promoted production project | Create/promote before deployment |
| Edge Function `artworks` | Deployed to dev | Deploy to production | `supabase functions deploy artworks` |
| Edge Function `_shared` | Deployed to dev | Deploy to production | `supabase functions deploy _shared` |
| CORS allowed origins | Development origins (e.g., `http://localhost:5173`, `http://127.0.0.1:5173`) | Production origins (e.g., `https://your-domain.com`) | Add to Edge Function or Supabase dashboard |
| Storage bucket `artworks` | Private (dev) | Private with same policies | Verify before production |
| Database migration | Dev migration applied | Apply to production DB | `supabase db exec` or migration CLI |
| HTTPS | Not enforced (local dev) | **Required** for production Supabase project | Obtain valid certificate |
| Custom domain | Not set | Recommended (e.g., `https://binaryface.com`) | Configure in Supabase and DNS |
| `VITE_API_BASE` env var | Not set in source | Set at build time via CI/CD | Never commit production value to Git |

### Environment Variables

**Never commit these to GitHub.** Use CI/CD or platform env var injection.

| Variable | Description | Development | Production |
|----------|-------------|-------------|------------|
| `VITE_API_BASE` | API base URL (overrides `/api/v1` default) | `/api/v1` (default, no env var needed) | `https://<proj>.supabase.co/functions/v1` |
| `SUPABASE_ANON_KEY` | Supabase anonymous project key | Available from Supabase dashboard | **Never in frontend code** — used only for non-management ops |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key | **Never in frontend code** — backend/admin only | **Never exposed to clients** |
| `NODE_ENV` | Build mode | `development` | `production` |
| Custom feature flags | Any app-specific configs | As needed | As needed |

**Production Setup Commands**:
```bash
# 1. Set production API base (CI/CD or manual before build)
export VITE_API_BASE=https://your-supabase-project.supabase.co/functions/v1

# 2. Deploy Edge Functions to production
supabase functions deploy artworks --no-verify-jwt
supabase functions deploy _shared --no-verify-jwt

# 3. Configure CORS for production origins
#   - Via Supabase dashboard: Project > Authentication > CORS
#   - Or via Edge Function middleware: add allowed origins

# 4. Apply database migration to production
supabase db exec supabase/migrations/20261213090000_create_artworks.sql

# 5. Verify storage bucket policies are private
#   - Bucket: artworks
#   - Policies: no public access; service role full access

# 6. Build frontend with production env var
npm run build  # VITE_API_BASE must be set before this command
```

### Frontend API Configuration

**Build-time configuration** (not runtime):

```bash
# Set before build
VITE_API_BASE=https://abc123.supabase.co/functions/v1 npm run build

# Or in CI/CD pipeline:
#   - Add VITE_API_BASE as secret/env var
#   - Inject at build step
#   - Never bake into source code
```

**The variable is read in `src/features/sharing/types/sharing.ts`:**
```typescript
const _importMeta = import.meta as { env?: { VITE_API_BASE?: string } };
export const API_BASE = (_importMeta.env?.VITE_API_BASE || '/api/v1') as string;
```

If `VITE_API_BASE` is undefined, defaults to `/api/v1` (development-only path).

### CORS Allowed Origins

**Production CORS configuration** must include:

```text
https://your-domain.com
```

**Additionally**, if supporting local development alongside production:
```text
http://localhost:5173
https://your-domain.com
```

**Current CORS** (from `_shared/cors.ts`) includes development origins. **Production origins must be added** before deployment.

**Add CORS origins** via:
- Supabase project dashboard: Authentication > CORS
- Or Edge Function custom middleware

### Database Migration Deployment

**Migration**: `20261213090000_create_artworks.sql`

**Apply via**:
```bash
supabase db exec supabase/migrations/20261213090000_create_artworks.sql
```

**Ensures**:
- Table `public.artworks` created with all constraints
- RLS enabled with zero anon/auth policies (intentional fail-closed)
- Indexes: `artworks_active_idx`, `artworks_public_created_idx`
- Trigger `artworks_touch_updated_at` for automatic `updated_at` refresh

**Do NOT modify** DB constraints without documenting and justifying a new migration (per Phase 3.1 scope restrictions).

### Storage Bucket and Policies

**Bucket**: `artworks` (must remain PRIVATE)

**Required Policies** (enforced by Supabase RLS — already configured in V1 migration):

```sql
-- These are INTENTIONALLY absent in V1 (fail-closed design):
-- REVOKE all on public.artworks from anon;
-- REVOKE all on public.artworks from authenticated;
-- Only service role retains full access
```

**If public URL access is ever needed**:
1. Create signed URLs via Supabase SDK (frontend never uses public URLs directly)
2. Never make the bucket `public` in Supabase console
3. All client image delivery MUST go through `/functions/v1/artwork-media/:id`

**Never** expose service-role credentials in frontend code. The frontend only uses the anon key — all management operations go through Edge Functions with management secret.

### Secret Management (Production)

**Management Secret**:
- Received from `createArtwork()` response
- Stored in **component memory only** (client-side)
- **NEVER** in localStorage, sessionStorage, URLs, QR codes, iframe HTML, or source code
- Sent via `x-management-secret` header for PATCH/DELETE operations
- If lost: "Owner management cannot be recovered through the current anonymous ownership mechanism"

**Production Reminders**:
- ✅ Secret is one-time only — store securely during creation flow
- ✅ Never persist in any browser storage
- ✅ Never include in URLs or shareable links
- ✅ Never log to console
- ✅ If secret is lost, owner management is irrecoverable (design decision)

### Domain and HTTPS Requirements

- **HTTPS required** for production Supabase project
- **Obtain valid certificate** via:
  - Supabase-managed custom domain (recommended)
  - Personal certificate (e.g., Let's Encrypt)
  - Corporate PKI
- **All API calls** go through `VITE_API_BASE` — must use `https://` in production
- **No `localhost`** in production build — set `VITE_API_BASE` to production origin
- **Custom domain** recommended for both Supabase and frontend application

### Smoke Test Plan Reference

See `docs/sharing/PHASE_4_SMOKE_TEST_PLAN.md` for the complete test suite to run after deployment configuration.

**Do not deploy without completing the full smoke test plan and obtaining explicit approval.**

---

## Deployment Readiness Gates

| Gate | Requirement | Status |
|------|-------------|--------|
| G1. Production `VITE_API_BASE` configured | ✅ Must be set before `npm run build` | Pending |
| G2. Edge Functions deployed to production | ✅ `supabase functions deploy` completed | Pending |
| G3. CORS includes production origins | ✅ Must add production domain(s) | Pending |
| G4. Database migration applied to production DB | ✅ `supabase db exec` completed | Pending |
| G5. Storage bucket `artworks` remains private | ✅ Verified no public URL changes | Pending |
| G6. CORS configured (see §CORS) | ✅ See §CORS Configuration | Pending |
| G7. HTTPS enabled for Supabase project | ✅ Required before going live | Pending |
| G7. Smoke test plan executed | ✅ All 10 tests pass | Pending |

**Deployment is blocked** until all gates are green and explicit approval is given.

---

## Rollback Plan

If production issues are detected:

1. **Edge Function rollback**: `supabase functions deploy artworks@<previous-version>`
2. **Frontend rollback**: `npm run build` with previous `VITE_API_BASE` (reverted env var)
3. **Database rollback**: Not typically needed — migration is additive; can add reverse migration if needed
4. **CORS rollback**: Remove production origin from CORS config; dev origins restore

**Never roll back user data** — revoked artworks remain revoked; management secrets remain one-time only.

---

## Production Checklist (Final)

Before explicit deployment approval, verify:

- [ ] `VITE_API_BASE` set to production Supabase function URL
- [ ] Edge Functions `artworks` and `_shared` deployed to production
- [ ] CORS includes production origin(s) (e.g., `https://your-domain.com`)
- [ ] Database migration applied to production Supabase project
- [ ] Storage bucket `artworks` still private (no policy changes)
- [ ] HTTPS enabled for Supabase project and custom domain (if used)
- [ ] `SUPABASE_ANON_KEY` NOT in frontend source code or build output
- [ ] `SUPABASE_SERVICE_ROLE_KEY` NOT in frontend source code or build output
- [ ] All 10 smoke test cases from `PHASE_4_SMOKE_TEST_PLAN.md` pass
- [ ] Team reviewed and acknowledged the 3 warnings (private visibility, uniform-character, no gallery)
- [ ] Explicit approval granted for deployment

---

**Do not deploy without explicit approval.** Complete the audit, document evidence, and report blockers first.

*Phase 4 Deployment Plan Complete — Awaiting explicit approval before any deployment operations.*