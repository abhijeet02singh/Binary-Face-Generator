/**
 * Frontend API client for the artwork sharing feature.
 *
 * Pure TypeScript, no dependencies. Uses the browser `fetch` API.
 * Errors are thrown as `ApiError` with the structured error code.
 */

import {
  ArtworkPublicMetadata,
  CreateArtworkResponse,
  UpdateArtworkInput,
  UpdateArtworkResponse,
  DeleteArtworkResponse,
  ApiError,
  API_BASE,
  MANAGEMENT_SECRET_HEADER,
} from '../features/sharing/types/sharing';

export class ArtworkApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, string>;

  constructor(error: ApiError, status: number) {
    super(error.message);
    this.code = error.code;
    this.status = status;
    this.details = error.details;
  }

  static async fromResponse(res: Response): Promise<ArtworkApiError> {
    const body = await res.json().catch(() => ({ error: { code: 'INTERNAL_ERROR', message: 'Invalid error response' } }));
    return new ArtworkApiError(body.error, res.status);
  }
}

/** Validate HTTP response; throw on error, return parsed data on success. */
async function parseResponse<T>(res: Response): Promise<T> {
  if (res.ok) {
    const json = await res.json();
    return json.data as T;
  }
  throw await ArtworkApiError.fromResponse(res);
}

/**
 * Create a new artwork.
 *
 * Phase 1 returns 501 NOT_IMPLEMENTED; Phase 2 will upload PNG + metadata.
 * @param formData multipart form with file, mode, title, description, settings, settingsVersion
 */
export async function createArtwork(formData: FormData): Promise<CreateArtworkResponse> {
  const res = await fetch(`${API_BASE}/artworks`, {
    method: 'POST',
    body: formData,
    // No credentials — anonymous
  });
  return parseResponse<CreateArtworkResponse>(res);
}

/**
 * Fetch public artwork metadata.
 */
export async function getArtwork(id: string): Promise<ArtworkPublicMetadata> {
  const res = await fetch(`${API_BASE}/artworks/${encodeURIComponent(id)}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  return parseResponse<ArtworkPublicMetadata>(res);
}

/**
 * Update artwork metadata (title, description, visibility).
 * Requires the one-time management secret returned at creation.
 */
export async function updateArtwork(
  id: string,
  input: UpdateArtworkInput,
  managementSecret: string,
): Promise<UpdateArtworkResponse> {
  const res = await fetch(`${API_BASE}/artworks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      [MANAGEMENT_SECRET_HEADER]: managementSecret,
    },
    body: JSON.stringify(input),
  });
  return parseResponse<UpdateArtworkResponse>(res);
}

/**
 * Delete (revoke) an artwork permanently.
 * Requires the one-time management secret returned at creation.
 */
export async function deleteArtwork(
  id: string,
  managementSecret: string,
): Promise<DeleteArtworkResponse> {
  const res = await fetch(`${API_BASE}/artworks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: {
      [MANAGEMENT_SECRET_HEADER]: managementSecret,
    },
  });
  return parseResponse<DeleteArtworkResponse>(res);
}

/**
 * Build the multipart form for creation from a PNG blob and settings.
 * Convenience helper for the future Get Link dialog.
 */
export function buildCreateArtworkForm(
  pngBlob: Blob,
  mode: 'binary' | 'color-ascii',
  title: string,
  description: string | null,
  settings: Record<string, unknown>,
  settingsVersion: number,
): FormData {
  const form = new FormData();
  form.append('mode', mode);
  form.append('title', title);
  if (description !== null && description !== undefined) form.append('description', description);
  form.append('settings', JSON.stringify(settings));
  form.append('settingsVersion', String(settingsVersion));
  form.append('file', pngBlob, 'artwork.png');
  return form;
}

/**
 * Resolve a relative app route (e.g. `/artwork/:id` or `/embed/:id`) against
 * the current frontend application origin.
 */
export function resolveAppUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * Resolve a relative Edge Function media route (`/functions/v1/artwork-media/:id`)
 * against the configured Supabase API origin (when `VITE_API_BASE` is absolute),
 * falling back to the frontend origin when `API_BASE` is relative.
 */
export function resolveMediaUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  let mediaOrigin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  if (/^https?:\/\//i.test(API_BASE)) {
    try {
      mediaOrigin = new URL(API_BASE).origin;
    } catch {
      // Keep fallback origin
    }
  }
  return `${mediaOrigin}${path.startsWith('/') ? path : `/${path}`}`;
}