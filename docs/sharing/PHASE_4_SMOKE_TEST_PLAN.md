# Phase 4 Smoke Test Plan — BinaryFace Studio Share & Embed

## Purpose

Verify that the Share & Embed infrastructure functions correctly after production configuration. These tests must be run against a running local Supabase instance (or production-like staging) with the production `VITE_API_BASE` configured.

**Do not deploy to production without running these tests first.**

---

### Test Environment

| Item | Value |
|------|-------|
| Frontend URL | `http://localhost:5173` (with `VITE_API_BASE=https://<prod>.supabase.co/functions/v1`) |
| Supabase Instance | Local running instance (`supabase start`) or production staging |
| Artwork IDs | Generated during test execution (unique per test) |
| Management Secrets | Returned from `createArtwork()` — stored in component memory only |

---

### Test 1: Create Binary Artwork

| Field | Value |
|-------|-------|
| **Prerequisites** | Binary Portrait studio open; valid PNG source uploaded |
| **Steps** | 1. Click "Get Link" in ExportPanel<br>2. Fill title: "Binary Test Artwork"<br>3. Click "Create Link"<br>4. Note artwork ID and management secret shown |
| **Expected** | ✅ Artwork created with `binary` mode, `unlisted` visibility<br>✅ Management secret returned; stored in dialog state only<br>✅ Artwork link, image link, embed link, and QR code displayed<br>✅ Only generated PNG uploaded (not source photo) |
| **Pass/Fail** | / |

---

### Test 2: Create Color ASCII Artwork

| Field | Value |
|-------|-------|
| **Prerequisites** | Color ASCII studio open; valid PNG source uploaded |
| **Steps** | 1. Click "Get Link" in ExportPanel<br>2. Fill title: "Color ASCII Test Artwork"<br>3. Click "Create Link"<br>4. Note artwork ID and management secret |
| **Expected** | ✅ Artwork created with `color-ascii` mode, `unlisted` visibility<br>✅ Same workflow as Binary but different mode<br>✅ Management secret handled identically |
| **Pass/Fail** | / |

---

### Test 3: Retrieve Metadata

| Field | Value |
|-------|-------|
| **Prerequisites** | Artwork created in Test 1 or 2 |
| **Steps** | 1. Navigate to `/artwork/ARTWORK_ID`<br>2. Verify metadata loads: title, mode badge, visibility indicator<br>3. Verify image renders via controlled media endpoint<br>4. Verify management secret NOT displayed anywhere on page |
| **Expected** | ✅ Metadata loads successfully<br>✅ Title matches creation<br>✅ Mode shows "binary" or "color-ascii"<br>✅ Visibility shows "unlisted"<br>✅ Artwork image renders<br>✅ No management secret exposed in UI or browser tools |
| **Pass/Fail** | / |

---

### Test 4: Open Artwork Page

| Field | Value |
|-------|-------|
| **Prerequisites** | Artwork created in Test 1 or 2 |
| **Steps** | 1. Navigate to `/artwork/ARTWORK_ID`<br>2. Verify page loads (not 404)<br>3. Verify download button visible (for unlisted)<br>4. Test "Copy artwork link" clipboard<br>5. Test "Revoke sharing" with management secret (optional, for later tests) |
| **Expected** | ✅ Page renders without error<br>✅ Artwork displays<br>✅ Controls functional<br>✅ Copy to clipboard works<br>✅ Revoke (if attempted) follows confirmation flow |
| **Pass/Fail** | / |

---

### Test 5: Open Direct Image URL

| Field | Value |
|-------|-------|
| **Prerequisites** | Artwork created in Test 1 or 2 |
| **Steps** | 1. From artwork page, click "Direct image link"<br>2. Navigate to the URL directly in browser<br>3. Verify PNG renders (not HTML page)<br>4. Open Dev Tools → Network tab → verify `Content-Type: image/png`<br>5. Verify `Cache-Control: no-store` header present<br>6. Refresh page — image still loads (confirming no destructive caching) |
| **Expected** | ✅ PNG image renders in browser<br>✅ `Content-Type: image/png` in network headers<br>✅ `Cache-Control: no-store` present<br>✅ Refresh does not break image loading |
| **Pass/Fail** | / |

---

### Test 6: Load Embed in External Website

| Field | Value |
|-------|-------|
| **Prerequisites** | Artwork created in Test 1 or 2 |
| **Steps** | 1. Click "Copy embed URL" from artwork page<br>2. In separate browser window/incognito window, create minimal HTML:<br>```html<br><iframe src="https://your-app-domain/embed/ARTWORK_ID"<br>    width="600" height="600" loading="lazy"<br    style="border:0;max-width:100%;" title="BinaryFace artwork"></iframe>```<br>3. Load the HTML page<br>4. Verify artwork renders inside iframe<br>5. Verify no editor navigation or unrelated UI visible<br>6. Test with management secret (should work if secret valid)<br>7. **Test revoked artwork** — revoke sharing, then reload iframe; verify error state |
| **Expected** | ✅ Artwork renders inside iframe<br>✅ No editor UI or unrelated application visible<br>✅ Title "BinaryFace artwork" set correctly<br>✅ Revoked artwork shows error state (410 Gone) instead of image |
| **Pass/Fail** | / |

---

### Test 7: Update Visibility

| Field | Value |
|-------|-------|
| **Prerequisites** | Artwork with valid management secret |
| **Steps** | 1. Open share dialog for existing artwork<br>2. Change visibility from "unlisted" to "public"<br>3. Click "Create Link" (or update existing)<br>4. Navigate to `/artwork/ARTWORK_ID` — verify visibility changed<br>5. Test that public artwork behaves differently from unlisted (e.g., different discovery characteristics)<br>6. Change visibility back to "unlisted" if desired |
| **Expected** | ✅ Visibility updated to "public"<br>✅ UI refreshes to reflect new visibility<br>✅ Public artwork has different characteristics from unlisted (as per product requirements)<br>✅ Changing back to "unlisted" works identically |
| **Pass/Fail** | / |

---

### Test 8: Reject Invalid Management Secret

| Field | Value |
|-------|-------|
| **Prerequisites** | Artwork with valid management secret from creation |
| **Steps** | 1. Note the valid management secret from artwork creation<br>2. Attempt PATCH update with **wrong** secret (e.g., `aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`)<br>3. Attempt DELETE revocation with **wrong** secret<br>4. Verify error feedback shown in UI<br>5. Verify artwork state unchanged after failed operation |
| **Expected** | ✅ 403 Forbidden response received (or appropriate error)<br>✅ UI shows error feedback (not success)<br>✅ Artwork title/visibility unchanged after failed operation<br>✅ Valid secret still works for subsequent operations |
| **Pass/Fail** | / |

---

### Test 9: Revoke Artwork

| Field | Value |
|-------|-------|
| **Prerequisites** | Artwork with valid management secret |
| **Steps** | 1. Confirm revocation dialog: "Revoke sharing for this artwork? This will permanently delete the artwork and make all existing links inaccessible."<br>2. Click "Revoke" (or call API with management secret)<br>3. Note confirmation<br>4. Navigate to `/artwork/ARTWORK_ID` — verify 410 Gone<br>5. Try direct media URL `/functions/v1/artwork-media/ARTWORK_ID` — verify 410 Gone<br>6. Try embed page `/embed/ARTWORK_ID` — verify error state<br>7. Attempt to create new link with old management secret — verify prevented<br>8. Create new artwork — should work (different ID, fresh management secret) |
| **Expected** | ✅ Revocation confirmed<br>✅ `/artwork/ARTWORK_ID` returns 410 Gone<br>✅ Media endpoint returns 410 Gone<br>✅ Embed page shows error state<br>✅ Old management secret no longer works for any operation<br>✅ New artwork creation works independently |
| **Pass/Fail** | / |

---

### Test 10: Verify All Controlled URLs Reject Revoked Artwork

| Field | Value |
|-------|-------|
| **Prerequisites** | Artwork revoked in Test 9 |
| **Steps** | 1. Test every controlled endpoint after revocation:<br>   - `GET /artwork/ARTWORK_ID` → expect 410 Gone<br>   - `GET /functions/v1/artwork-media/ARTWORK_ID` → expect 410 Gone<br>   - `GET /embed/ARTWORK_ID` → expect error state in UI<br>   - `POST /api/v1/artworks` with old management secret → expect 401/403<br>   - Try creating new artwork with fresh source — should work (different ID)<br>2. Verify no controlled URL grants access to revoked artwork |
| **Expected** | ✅ All five endpoints properly reject revoked artwork<br>✅ New artwork creation works independently (different ID)<br>✅ No URL grants access to deleted/revoked artwork<br>✅ Management secret from revoked artwork invalid for all operations |
| **Pass/Fail** | / |

---

### Test 11: Refresh and Navigation Behavior

| Field | Value |
|-------|-------|
| **Prerequisites** | Artwork created with management secret visible in session |
| **Steps** | 1. Create artwork; note management secret<br>2. Refresh the page (F5)<br>3. Navigate away and back to the same artwork page<br>4. Verify management secret is NOT persisted (should be lost)<br>5. If secret lost, verify owner management cannot be recovered (per design)<br>6. Create new artwork — management secret fresh |
| **Expected** | ✅ Page refresh does NOT lose artwork data (artwork persists via ID)<br>⚠️ Management secret IS lost (design decision — not persisted to localStorage/sessionStorage)<br>⚠️ If secret lost: "Owner management cannot be recovered through the current anonymous ownership mechanism"<br>✅ New artwork creation works with fresh secret |
| **Pass/Fail** | / |

---

### Test 12: Mobile Responsive Layout

| Field | Value |
|-------|-------|
| **Prerequisites** | Any test state; browser dev tools responsive mode |
| **Steps** | 1. Open dev tools → toggle device toolbar (Ctrl+Shift+M)<br>2. Select mobile device (e.g., iPhone 13)<br>3. Interact with Get Link dialog — verify it collapses to single column<br>4. Verify buttons are touch-friendly (≥ 44px height)<br>5. Test ExportPanel "Get Link" button visibility and tap target<br>6. Verify QR code is scannable at mobile sizes |
| **Expected** | ✅ Get Link dialog collapses to single column layout<br>✅ All buttons have minimum 44px touch target<br>✅ ExportPanel "Get Link" button accessible<br>✅ QR code dimensions sufficient for mobile scanning<br>✅ No horizontal scrolling required |
| **Pass/Fail** | / |

---

### Test Execution Summary

| Test # | Description | Result |
|--------|-------------|--------|
| 1 | Create Binary artwork | / |
| 2 | Create Color ASCII artwork | / |
| 3 | Retrieve metadata | / |
| 4 | Open artwork page | / |
| 5 | Open direct image URL | / |
| 6 | Load embed in external website | / |
| 7 | Update visibility | / |
| 8 | Reject invalid management secret | / |
| 9 | Revoke artwork | / |
| 10 | Verify all controlled URLs reject revoked artwork | / |
| 11 | Refresh and navigation behavior | / |
| 12 | Mobile responsive layout | / |

**All tests must pass before production deployment approval.**

---

## Smoke Test Execution Instructions

1. **Start local Supabase**: `supabase start`
2. **Set production API base**: `export VITE_API_BASE=https://<your-project>.supabase.co/functions/v1`
3. **Start dev server**: `npm run dev`
4. **Run tests sequentially** — each test depends on artwork creation from previous steps
5. **Record results** in the table above
6. **Fix any failures** before considering production deployment
7. **Stop local Supabase** after all tests complete

**Do not proceed to production deployment until all 12 smoke tests pass.**

---

*Phase 4 Smoke Test Plan Complete — Execute before production deployment approval.*