/**
 * Shared API contract types for the BinaryFace Studio Share & Embed backend.
 *
 * This module is the single source of truth for the artwork API contract. It
 * is plain TypeScript (no Deno globals, no DOM, no Node APIs) so it can be
 * imported by:
 *   - Supabase Edge Functions (`supabase/functions/_shared/*`)
 *   - Frontend code (`src/features/sharing`, `src/services/artworkApi`)
 *
 * See docs/sharing/API_SPECIFICATION.md for the full contract.
 */

/* ── Enums ─────────────────────────────────────────────────────────────────── */

/** Rendering mode of the shared artwork. */
export type ArtworkMode = 'binary' | 'color-ascii' | 'uniform-character';

/** Link-accessibility of an artwork. `unlisted` is the default. */
export type ArtworkVisibility = 'unlisted' | 'public' | 'private';

/** Lifecycle status. `deleted` artworks are revoked and never served. */
export type ArtworkStatus = 'active' | 'deleted';

/* ── Input payloads (client → API) ─────────────────────────────────────────── */

/** Fields accepted by POST /artworks (multipart/form-data). */
export interface CreateArtworkInput {
  mode: ArtworkMode;
  title: string;
  description: string | null;
  /** JSON-serialized renderer settings (validated per mode). */
  settings: Record<string, unknown>;
  settingsVersion: number;
  /** The rendered PNG. Phase 2 wires actual persistence. */
  file: Blob;
}

/** Fields accepted by PATCH /artworks/:id (application/json). */
export interface UpdateArtworkInput {
  title?: string;
  description?: string | null;
  visibility?: ArtworkVisibility;
}

/* ── Output payloads (API → client) ────────────────────────────────────────── */

/**
 * Safe public metadata returned by GET /artworks/:id.
 *
 * INVARIANT: this type must never carry the management secret, its hash,
 * Storage credentials or the internal storage path. `sanitizeArtworkMetadata`
 * in `_shared/validation.ts` enforces this at runtime; tests assert it.
 */
export interface ArtworkPublicMetadata {
  id: string;
  title: string;
  description: string | null;
  mode: ArtworkMode;
  visibility: ArtworkVisibility;
  mimeType: 'image/png';
  width: number;
  height: number;
  settingsVersion: number;
  settings: Record<string, unknown>;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
  artworkUrl: string;
  embedUrl: string;
  imageUrl: string;
}

/** Response of POST /artworks (once implemented in Phase 2). */
export interface CreateArtworkResponse {
  id: string;
  visibility: ArtworkVisibility;
  artworkUrl: string;
  embedUrl: string;
  imageUrl: string;
  /**
   * The one-time owner-management secret. Returned ONLY by creation, never by
   * any read endpoint. The server stores only a salted hash.
   */
  managementSecret: string;
}

/** Response of DELETE /artworks/:id. */
export interface DeleteArtworkResponse {
  id: string;
  status: ArtworkStatus;
  deletedAt: string;
}

/** Response of PATCH /artworks/:id. */
export interface UpdateArtworkResponse {
  id: string;
  title: string;
  description: string | null;
  visibility: ArtworkVisibility;
  updatedAt: string;
}

/* ── API contract versioning ───────────────────────────────────────────────── */

/** Supported `settingsVersion` values, keyed by artwork mode. */
export const SUPPORTED_SETTINGS_VERSIONS: Record<ArtworkMode, readonly number[]> = {
  binary: [1],
  'color-ascii': [1],
  'uniform-character': [1],
};

/** Highest known settings version per mode (used in validation errors). */
export const LATEST_SETTINGS_VERSION: Record<ArtworkMode, number> = {
  binary: 1,
  'color-ascii': 1,
  'uniform-character': 1,
};

/* ── Owner-management header (see SECURITY_DESIGN.md §Ownership) ───────────── */

/**
 * Dedicated authorization header carrying the one-time management secret for
 * owner operations (PATCH / DELETE). Deliberately NOT the OAuth `Authorization`
 * header so the two credential spaces can never be confused.
 */
export const MANAGEMENT_SECRET_HEADER = 'x-management-secret';

/* ── Error envelope (consistent across all endpoints) ──────────────────────── */

/** Machine-readable error codes. Stable contract — do not rename. */
export type ApiErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNSUPPORTED_SETTINGS_VERSION'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'PAYLOAD_TOO_LARGE'
  | 'NOT_FOUND'
  | 'GONE'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_IMPLEMENTED'
  | 'INTERNAL_ERROR';

export interface ApiErrorBody {
  error: {
    code: ApiErrorCode;
    message: string;
    /** Field-level hints for VALIDATION_ERROR. */
    details?: Record<string, string>;
  };
}

export interface ApiSuccessBody<T> {
  data: T;
}
