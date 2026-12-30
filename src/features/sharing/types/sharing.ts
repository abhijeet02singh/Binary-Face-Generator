/**
 * Frontend-facing types for the Share & Embed feature.
 *
 * Mirrors the API contract in `supabase/functions/_shared/types.ts` but
 * strips server-only fields. Imported by `src/services/artworkApi.ts` and
 * future UI components.
 */

export type ArtworkMode = 'binary' | 'color-ascii' | 'uniform-character';
export type ArtworkVisibility = 'unlisted' | 'public' | 'private';
export type ArtworkStatus = 'active' | 'deleted';

/** Public artwork metadata returned by GET /artworks/:id */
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
  createdAt: string;
  updatedAt: string;
  /** Relative URLs from the API (resolved against origin at runtime) */
  artworkUrl: string;
  embedUrl: string;
  imageUrl: string;
}

/** Response of POST /artworks (creation) */
export interface CreateArtworkResponse {
  id: string;
  visibility: ArtworkVisibility;
  artworkUrl: string;
  embedUrl: string;
  imageUrl: string;
  /** One-time management secret — store securely! */
  managementSecret: string;
}

/** Request payload for PATCH /artworks/:id */
export interface UpdateArtworkInput {
  title?: string;
  description?: string | null;
  visibility?: ArtworkVisibility;
}

/** Response of PATCH /artworks/:id */
export interface UpdateArtworkResponse {
  id: string;
  title: string;
  description: string | null;
  visibility: ArtworkVisibility;
  updatedAt: string;
}

/** Response of DELETE /artworks/:id */
export interface DeleteArtworkResponse {
  id: string;
  status: ArtworkStatus;
  deletedAt: string;
}

/** Error envelope (API → client) */
export interface ApiError {
  code: string;
  message: string;
  details?: Record<string, string>;
}

/** API base URL (configured at build time via VITE_API_BASE) */
const _importMeta = import.meta as { env?: { VITE_API_BASE?: string } };

export const API_BASE = (_importMeta.env?.VITE_API_BASE || '/api/v1') as string;

/** Header used for owner-management operations */
export const MANAGEMENT_SECRET_HEADER = 'x-management-secret';