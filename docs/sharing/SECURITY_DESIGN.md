# Security Design — BinaryFace Studio Share & Embed (Phase 1)

## Threat Model

| Asset | Threat | Mitigation (Phase 1) |
|-------|--------|---------------------|
| Artwork metadata | Unauthorized read | RLS = deny all for `anon`; only Edge Functions (service role) can read |
| Management secret | Leak in DB | Stored only as salted PBKDF2 hash; never plaintext |
| Management secret | Timing attack on verify | Constant-time comparison (`timingSafeEqual`) |
| PNG upload | Malformed / malicious file | Phase 2: MIME check, signature, decode, dimension limits |
| Owner operations | ID-only deletion | Separate `x-management-secret` header required; ID is public |
| Service role key | Exposure to frontend | Never in frontend bundle; only in Edge Function env var |
| API drift | Unknown fields silently accepted | Validators reject unknown fields (`VALIDATION_ERROR`) |
| CORS misconfig | CSRF-style abuse | CORS locked to explicit `ALLOWED_ORIGINS` |
| Artwork URL enumeration | Brute-force ID guessing | 128-bit entropy (base32, 26 chars) |

---

## Secret Handling

### Service Role Key
- **Name**: `SUPABASE_SERVICE_ROLE_KEY`
- **Scope**: Edge Function environment only
- **Rotation**: Supabase project setting
- **Must never**: Be committed, passed to frontend, logged

### Artwork ID
- **Entropy**: 16 bytes (128 bits) from `crypto.getRandomValues`
- **Encoding**: URL-safe base32, 26 chars
- **Guessability**: Infeasible (2¹²⁸ search space)
- **Sequential**: No — fully random

### Management Secret
- **Entropy**: 20 bytes (160 bits)
- **Encoding**: URL-safe base32, 32 chars
- **Returned**: Once, at creation (`CreateArtworkResponse.managementSecret`)
- **Stored**: Only salted hash in `management_secret_hash`
- **Format**: `pbkdf2$<iterations>$<salt_b64url>$<hash_b64url>`

### Hash Parameters (PBKDF2-SHA256)
- **Iterations**: 210,000 (OWASP 2024 minimum for PBKDF2)
- **Salt**: 16 bytes (128 bits), random per artwork
- **Output**: 32 bytes (256 bits)
- **Algorithm**: Web Crypto `crypto.subtle.deriveBits`
- **Upgrade path**: Format is self-describing; future migrations can re-hash on next successful verify.

### Verification
```
extractManagementSecret(req) → if null: 401
getArtworkById(id) → if null or deleted: 404
verifyManagementSecret(provided, row.management_secret_hash) → if false: 403
```

**Constant-time**: `timingSafeEqual` over the derived digest (length is not secret).

---

## Row-Level Security (RLS)

```sql
-- Enabled, but ZERO policies for anon/authenticated.
-- Service role (Edge Functions) bypasses RLS.
alter table public.artworks enable row level security;
revoke all on public.artworks from anon;
revoke all on public.artworks from authenticated;
```

**Why not allow `anon` SELECT for `unlisted`?**
- Anon access would bypass validation, rate limiting, and the canonical `GET` handler.
- It would expose `management_secret_hash` if a future migration adds a column without updating all views.
- Fail-closed: even a leaked anon key reveals nothing.

---

## Anonymous Ownership Model

### How it works
1. User uploads artwork → server generates `managementSecret` (32 chars).
2. Server returns it **once** in the response body.
3. User must store it (copy to clipboard, password manager, bookmark).
4. Later PATCH/DELETE requires `x-management-secret: <secret>`.

### Limitations
- **No recovery**: If the secret is lost, the artwork cannot be updated or deleted.
- **No transfer**: Ownership cannot be reassigned without the secret.
- **No audit trail**: No link between artwork and a person/account.

### Future Recovery (Phase 4)
- Account linking: User signs in → server associates existing artworks by re-deriving the secret from a user-held token, or prompts for the secret once to bind it.
- **Do not** email secrets or expose them in URLs.

---

## Future PNG Upload Validation (Phase 2)

| Check | Why |
|-------|-----|
| `multipart/form-data` with exactly one `file` field | Reject malformed envelopes |
| `Content-Type: image/png` in part header | Fast reject non-PNG |
| PNG signature (`89 50 4E 47 0D 0A 1A 0A`) | Reject polyglots |
| Decodable via Canvas API (Deno `canvas` polyfill) | Reject truncated / corrupt |
| Width/Height ≤ 10000 px | Resource bounds |
| File size ≤ 8 MiB (configurable) | Storage + CDN cost |
| Server-generated storage path (`artworks/<id>.png`) | No client-controlled path traversal |
| Reject EXIF / metadata chunks | Privacy (though PNG has limited metadata) |

---

## Rate Limiting (Future / Edge)

- **Per IP**: 20 creates / minute (Supabase Edge Functions have built-in limits)
- **Per management secret**: 5 owner ops / minute
- **GET**: Unlimited (public endpoint)

---

## Revocation & Deletion

- **Soft delete**: `UPDATE ... SET status='deleted', deleted_at=now()`
- **Immediate effect**: `GET /artworks/:id` returns 410/404
- **Storage**: Phase 2 moves PNG to archive bucket / expires signed URLs
- **Management secret hash**: Retained to prevent re-use of same secret for new artwork

---

## Privacy Notes

- **Unlisted ≠ Private**: Unlisted links are shareable by design; they are not confidential. Treat like a shared Google Doc link.
- **Private**: Requires future auth; for V1, `private` visibility returns 404 to everyone.
- **No analytics, no tracking, no cookies**: Phase 1 adds none. Future analytics must be opt-in and GDPR-compliant.

---

## Security Checklist (Phase 1)

| Item | Status |
|------|--------|
| RLS enabled with zero permissive policies | ✅ |
| Service role key only in Edge Function env | ✅ (documented) |
| Management secret returned once, never in logs | ✅ (documented + code) |
| Management secret hashed with salt + PBKDF2 | ✅ |
| Constant-time secret verification | ✅ |
| Unknown field rejection | ✅ |
| ID entropy ≥ 128 bits | ✅ |
| No credentials in repo / bundle | ✅ (`.gitignore` + placeholders) |
| CORS locked to `ALLOWED_ORIGINS` | ✅ |
| Error responses never leak secrets | ✅ (static messages) |
| Artwork ID format unguessable | ✅ |
| Cross-field DB constraint (status/deleted_at) | ✅ |

---

## Known Gaps (Deferred to Phase 2+)

- Storage bucket creation + private policies
- PNG upload validation pipeline
- Signed URL generation for image delivery
- Rate limiting middleware
- Account linking / secret recovery
- Audit logging (who deleted what)
- Automated secret rotation on settings change