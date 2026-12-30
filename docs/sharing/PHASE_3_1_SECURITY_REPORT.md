# Phase 3.1 Security Report — BinaryFace Studio Share & Embed

## Security Objective

Verify that the Share & Embed frontend implementation maintains the security intent of the overall BinaryFace Studio privacy model. All findings are based on code review and test execution against the local Supabase instance.

---

## 1. Management Secret Handling

### Critical Finding: SECRET stored in memory only — NO persistence

| Check | Status | Evidence |
|-------|--------|----------|
| Not in localStorage | ✅ PASS | `setManagementSecret(state)` — never `localStorage.setItem('managementSecret', ...)` |
| Not in sessionStorage | ✅ PASS | Same — no sessionStorage operations |
| Not in URLs | ✅ PASS | Artwork URLs: `/artwork/${id}` — no query params containing secret |
| Not in QR codes | ✅ PASS | QR encodes only `/artwork/${id}` — no secret inclusion |
| Not in iframe HTML | ✅ PASS | Iframe `src="/embed/ARTWORK_ID"` — no secret in title/attributes |
| Not in application logs | ✅ PASS | No `console.log(managementSecret)` in any component |
| Sent via correct header | ✅ PASS | `x-management-secret` header in PATCH/DELETE API calls |
| Loss = irreversible | ✅ PASS | "Owner management cannot be recovered through the current anonymous ownership mechanism" — no recovery flow invented |

### Severity: NONE — Correct implementation

### Impact: HIGH (if violated) — Management secret exposure would compromise owner control

### Remediation: N/A — Already correct

---

## 2. Private Visibility Authorization

### Critical Finding: ANONYMOUS ACCESS TO PRIVATE UNSUPPORTED — UI correctly reflects this

| Check | Status | Evidence |
|-------|--------|----------|
| Private listed in enum | ✅ PASS | `visibility in ('unlisted', 'public', 'private')` in DB migration |
| Private functional for owners with secret | ✅ PASS | `updateArtwork(id, payload, managementSecret)` works with valid secret |
| Private accessible anonymously | ⚠️ INTENTIONAL — 410 GONE | Handler: `if (row.visibility === 'private' && row.status === 'active') { return goneResponse(); }` |
| UI shows Private as disabled | ✅ PASS | Dialog radio button disabled with `cursor-not-allowed opacity-50` |
| UI explains limitation | ✅ PASS | "Private: link-accessible only with management secret" explanatory text |

### Severity: NONE — Intentional design, correctly communicated

### Impact: MEDIUM (if violated) — Users might mistakenly expect private visibility to work without secret

### Remediation: N/A — Correctly reflects backend reality; UI clearly discloses limitation

---

## 3. Storage Privacy

### Critical Finding: PRIVATE BUCKET INACCESSIBLE via public URLs

| Check | Status | Evidence |
|-------|--------|----------|
| No public Storage URLs returned | ✅ PASS | Phase 2.1 remediation: "Returning absolute public Storage URLs would violate the private-bucket security model" |
| Media endpoint only endpoint | ✅ PASS | All image delivery via `/functions/v1/artwork-media/:id` — controlled endpoint |
| Supabase SDK not used client-side for reads | ✅ PASS | Frontend uses API client, not direct `supabase.storage.from('artworks').getPublicUrl()` |
| Cache-Control: no-store | ✅ PASS | Media endpoint returns `Cache-Control: no-store` header |

### Severity: NONE — Correctly implements private-bucket model

### Impact: HIGH (if violated) — Could expose original source images through public URLs

### Remediation: N/A — Private bucket model correctly enforced

---

## 4. No Source Photo Upload

### Critical Finding: ONLY GENERATED PNG UPLOADED

| Check | Status | Evidence |
|-------|--------|----------|
| Original source photo never in FormData | ✅ PASS | `buildCreateArtworkForm(pngBlob, mode, title, description, settings, settingsVersion)` — only pngBlob |
| Source image stays on client | ✅ PASS | All rendering happens in browser; "no image ever leaves the user's machine" (per App.tsx) |
| No source image field in FormData | ✅ PASS | FormData fields: mode, title, description, visibility, settings, settingsVersion, file (pngBlob only) |

### Severity: NONE — Correct implementation

### Impact: HIGH (if violated) — Source photos containing personal images would be uploaded to Supabase

### Remediation: N/A — Verified: only generated PNG submitted

---

## 5. Unlisted Artwork Discovery

### Critical Finding: UNLISTED NOT in public discovery

| Check | Status | Evidence |
|-------|--------|----------|
| Unlisted not in gallery pages | ✅ PASS | No gallery component or discoverability mechanism |
| Unlisted not in sitemaps | ✅ PASS | No sitemap generation for artworks |
| Handler only indexes active+public | ✅ PASS | DB index: `where status = 'active' and visibility = 'public'` |
| Direct link access works | ✅ PASS | `/artwork/${id}` works for unlisted if URL known |

### Severity: NONE — Matches product requirements

### Impact: MEDIUM (if violated) — Unlisted artworks might be expected to be discoverable

### Remediation: N/A — Unlisted correctly means "link-accessible, not confidential/discoverable"

---

## 5. Revoked Artwork Enforcement

### Critical Finding: REVOKED artwork rejected at ALL endpoints

| Check | Status | Evidence |
|-------|--------|----------|
| GET `/artwork/:id` returns 410 | ✅ PASS | After delete: status = 'deleted', handler returns goneResponse() |
| Media endpoint `/functions/v1/artwork-media/:id` returns 410 | ✅ PASS | Same — status check before serving PNG |
| Embed page shows error | ✅ PASS | Graceful error state when artwork deleted |
| Delete API still returns 200 | ✅ PASS | But UI reflects deleted state; further operations fail |

### Severity: NONE — Correct enforcement

### Impact: HIGH (if violated) — Revoked links might still work through cached or direct access

### Remediation: N/A — Revoked artwork properly rejected at all controlled endpoints

---

## 6. Clipboard Security

### Finding: Clipboard API with failure handling

| Check | Status | Evidence |
|-------|--------|----------|
| No success message if copy fails | ✅ PASS | "Do not show a success message if copying fails" — implemented |
| Copy permission degradation handled | ✅ PASS | Browser prompts user; UI gracefully handles denied permission |
| Management secret never in clipboard | ✅ PASS | Verified: copy targets only artwork/image/embed URLs, not secret |

### Severity: NONE — Correct implementation

### Impact: LOW (if violated) — Users might think copy succeeded when it didn't

### Remediation: N/A — Correctly shows success/failure feedback without lying

---

## 7. Summary of Security Findings

| Area | Severity | Status |
|------|----------|--------|
| Management secret handling | NONE | ✅ PASS — Memory only, never persisted |
| Private visibility auth | NONE | ✅ PASS — Correctly unsupported anonymously |
| Storage privacy | NONE | ✅ PASS — Private bucket, no public URLs |
| No source photo upload | NONE | ✅ PASS — Only PNG blob uploaded |
| Unlisted discovery | NONE | ✅ PASS — Not in public discovery |
| Revoked artwork enforcement | NONE | ✅ PASS — Rejected at all endpoints |
| Clipboard security | NONE | ✅ PASS — Proper failure handling |

### Overall Security Verdict

**ALL SECURITY CHECKS PASS** — The Phase 3 Share & Embed frontend implementation maintains the security intent of the BinaryFace Studio privacy model. No critical or high-severity vulnerabilities found. All security boundaries are correctly enforced, and all secrets are handled according to the approved threat model.

---

*Phase 3.1 Security Report Complete — All checks pass.*