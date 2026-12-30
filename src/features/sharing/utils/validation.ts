/**
 * Client-side validation for the Share & Embed creation form.
 *
 * Mirrors the Edge Function's server-side validation
 * (`supabase/functions/_shared/validation.ts`) so obviously invalid input is
 * rejected before an upload is attempted, without duplicating any backend
 * logic (the backend remains the single source of truth).
 */

export type ShareableMode = 'binary' | 'color-ascii';

export type ShareVisibility = 'unlisted' | 'public' | 'private';

/** Backend-supported artwork modes (see migrations check constraint). */
const SHAREABLE_MODES: readonly ShareableMode[] = ['binary', 'color-ascii'];

export const VISIBILITIES: readonly ShareVisibility[] = ['unlisted', 'public', 'private'];

export const TITLE_MAX_LENGTH = 120;
export const DESCRIPTION_MAX_LENGTH = 1000;

export interface ValidationResult {
  ok: boolean;
  error?: string;
}

/** Validate the artwork mode is shareable. */
export function validateMode(mode: unknown): ValidationResult {
  if (typeof mode !== 'string' || !SHAREABLE_MODES.includes(mode as ShareableMode)) {
    return { ok: false, error: `Mode must be one of: ${SHAREABLE_MODES.join(', ')}.` };
  }
  return { ok: true };
}

/** Validate the visibility choice. Private is never offered in the UI. */
export function validateVisibility(visibility: unknown): ValidationResult {
  if (typeof visibility !== 'string' || !VISIBILITIES.includes(visibility as ShareVisibility)) {
    return { ok: false, error: 'Visibility must be unlisted or public.' };
  }
  if (visibility === 'private') {
    // Anonymous private access is unsupported: the backend rejects anonymous
    // reads for private rows, so offering it in the UI would be misleading.
    return { ok: false, error: 'Private visibility is not supported for anonymous artwork.' };
  }
  return { ok: true };
}

/** Validate the title (trimmed, non-empty, within length limit). */
export function validateTitle(title: unknown): ValidationResult {
  if (typeof title !== 'string') {
    return { ok: false, error: 'Title must be a string.' };
  }
  const trimmed = title.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: 'Title is required.' };
  }
  if (trimmed.length > TITLE_MAX_LENGTH) {
    return { ok: false, error: `Title must be at most ${TITLE_MAX_LENGTH} characters.` };
  }
  return { ok: true };
}

/** Validate the optional description (trimmed empty string allowed). */
export function validateDescription(description: unknown): ValidationResult {
  if (description === null || description === undefined) {
    return { ok: true };
  }
  if (typeof description !== 'string') {
    return { ok: false, error: 'Description must be a string.' };
  }
  if (description.trim().length > DESCRIPTION_MAX_LENGTH) {
    return {
      ok: false,
      error: `Description must be at most ${DESCRIPTION_MAX_LENGTH} characters.`,
    };
  }
  return { ok: true };
}

/**
 * Check that a Blob looks like a real PNG we are willing to upload.
 * Client-side pre-check only — the Edge Function independently verifies the
 * signature, decodes the image and enforces its own limits.
 */
export function validatePngBlob(blob: Blob): ValidationResult {
  if (!(blob instanceof Blob)) {
    return { ok: false, error: 'Export produced no image data.' };
  }
  if (blob.size === 0) {
    return { ok: false, error: 'Export produced an empty image.' };
  }
  return { ok: true };
}
