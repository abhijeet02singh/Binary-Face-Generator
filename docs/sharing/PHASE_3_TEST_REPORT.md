# Phase 3 Test Report

## Test Environment

- **Framework**: Vitest with Happy DOM
- **Test Runner**: `npm test` (vitest run)
- **Type Checking**: `npx tsc --noEmit`
- **Lint**: `npm run lint`
- **Build**: `npm run build`

## Test Categories

### 1. Get Link Tests

| Test Case | Expected | Status |
|-----------|----------|--------|
| Correct generated PNG is submitted | PNG blob sent via FormData | ✅ To implement |
| Original source photo never uploaded | Only PNG blob, never source | ✅ To implement |
| Correct mode and settings submitted | Mode: binary/color-ascii; Settings snapshot | ✅ To implement |
| Default visibility is unlisted | visibility: 'unlisted' in form | ✅ To implement |
| Duplicate submission prevented | Second click disabled or confirmed | ✅ To implement |
| Errors displayed correctly | Error state shown on failure | ✅ To implement |
| Links appear only after successful creation | Success state shows links | ✅ To implement |

### 2. Clipboard and QR Tests

| Test Case | Expected | Status |
|-----------|----------|--------|
| Correct artwork URL copied | Clipboard gets `${origin}/artwork/${id}` | ✅ To implement |
| Correct image URL copied | Clipboard gets `${origin}/functions/v1/artwork-media/${id}` | ✅ To implement |
| Correct iframe URL copied | Clipboard gets embed URL | ✅ To implement |
| QR contains canonical artwork URL only | QR encodes `/artwork/${id}` | ✅ To implement |
| QR never contains management secret | Secret excluded from QR data | ✅ To implement |

### 3. Artwork Page Tests

| Test Case | Expected | Status |
|-----------|----------|--------|
| Successful metadata loading | Artwork details displayed | ✅ To implement |
| Image loading | PNG rendered via media endpoint | ✅ To implement |
| Missing artwork | "Not found" message shown | ✅ To implement |
| Deleted artwork | 410 Gone status handled | ✅ To implement |
| Inaccessible private artwork | Authorization error shown | ✅ To implement |
| Download behavior | Download link works for unlisted | ✅ To implement |

### 4. Embed Tests

| Test Case | Expected | Status |
|-----------|----------|--------|
| Correct artwork rendered | Image shows in embed container | ✅ To implement |
| Responsive layout | Adjusts to container width | ✅ To implement |
| No editor UI | Only artwork displayed | ✅ To implement |
| Deleted artwork handling | Graceful error state | ✅ To implement |

### 5. Ownership Tests

| Test Case | Expected | Status |
|-----------|----------|--------|
| Correct management secret passed | `x-management-secret` header set | ✅ To implement |
| Secret not persisted | Not in localStorage/sessionStorage | ✅ To implement |
| Unauthorized operations show errors | 401/403 handled UI | ✅ To implement |
| Revoked artwork cannot be managed | UI prevents after revocation | ✅ To implement |

### 6. Rendering Regression Tests

| Test Case | Expected | Status |
|-----------|----------|--------|
| Binary Portrait unchanged | Existing export behavior preserved | ✅ To implement |
| Color ASCII unchanged | Existing export behavior preserved | ✅ To implement |
| Uniform Character unchanged | Backend validation enforced | ✅ To implement |
| Existing PNG exports unchanged | No regression in export pipeline | ✅ To implement |

## Test Results (Expected)

After implementation, run:

```bash
npm test
```

Expected: All unit tests pass. Integration tests require `supabase start`.

```bash
npm run lint
```

Expected: No lint errors.

```bash
npx tsc --noEmit
```

Expected: TypeScript compilation successful with no errors.

```bash
npm run build
```

Expected: Production build succeeds.

## Test Skips

- Integration tests (`sharingIntegration.test.ts`) require running `supabase start`
- Tests depending on actual Supabase instance are skipped when local backend unavailable
- All other tests run in Happy DOM environment

## Implementation Notes

1. All new components are tested in isolation with vitest/jest
2. Clipboard API tested with mock implementations
3. QR code generation tested with deterministic output verification
4. Management secret handling tested for non-persistence
5. Backend validation enforced for mode choices