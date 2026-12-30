/**
 * Strict request validation for the artwork API.
 *
 * Principles:
 *   - Reject unsupported values instead of silently coercing them.
 *   - Unknown fields are errors, not warnings (prevents contract drift and
 *     accidental persistence of unvetted data).
 *   - All validators return a discriminated result instead of throwing, so
 *     handlers can map failures to stable error codes.
 *
 * Pure functions only: no network, no DOM, no crypto — fully unit-testable.
 */

import type {
  ArtworkMode,
  ArtworkVisibility,
  SUPPORTED_SETTINGS_VERSIONS,
} from './types.ts';

/* ── Result helpers ────────────────────────────────────────────────────────── */

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export const ok = <T>(value: T): ValidationResult<T> => ({ ok: true, value });
export const fail = (error: string): ValidationResult<never> => ({ ok: false, error });

/* ── Constants (aligned with the DB migration constraints) ─────────────────── */

export const TITLE_MIN_LENGTH = 1;
export const TITLE_MAX_LENGTH = 120;
export const DESCRIPTION_MAX_LENGTH = 1000;

export const MODES: readonly ArtworkMode[] = ['binary', 'color-ascii'] as const;
export const VISIBILITIES: readonly ArtworkVisibility[] = ['unlisted', 'public', 'private'] as const;

/** Dimension sanity bounds (server-enforced in Phase 2; mirrored in docs). */
export const MAX_IMAGE_DIMENSION = 20000;

/* ── Primitives ────────────────────────────────────────────────────────────── */

export function validateMode(value: unknown): ValidationResult<ArtworkMode> {
  if (typeof value !== 'string' || !MODES.includes(value as ArtworkMode)) {
    return fail(`mode must be one of: ${MODES.join(', ')}`);
  }
  return ok(value as ArtworkMode);
}

export function validateVisibility(value: unknown): ValidationResult<ArtworkVisibility> {
  if (typeof value !== 'string' || !VISIBILITIES.includes(value as ArtworkVisibility)) {
    return fail(`visibility must be one of: ${VISIBILITIES.join(', ')}`);
  }
  return ok(value as ArtworkVisibility);
}

/** Trim + length-check a required title. */
export function validateTitle(value: unknown): ValidationResult<string> {
  if (typeof value !== 'string') return fail('title must be a string');
  const title = value.trim();
  if (title.length < TITLE_MIN_LENGTH) return fail('title must not be empty');
  if (title.length > TITLE_MAX_LENGTH) {
    return fail(`title must be at most ${TITLE_MAX_LENGTH} characters`);
  }
  return ok(title);
}

/** Trim + length-check an optional description (null clears it). */
export function validateDescription(value: unknown): ValidationResult<string | null> {
  if (value === null || value === undefined) return ok(null);
  if (typeof value !== 'string') return fail('description must be a string or null');
  const description = value.trim();
  if (description.length > DESCRIPTION_MAX_LENGTH) {
    return fail(`description must be at most ${DESCRIPTION_MAX_LENGTH} characters`);
  }
  return ok(description.length === 0 ? null : description);
}

/**
 * Validate a positive settings version against the supported set for a mode.
 * Unsupported versions are REJECTED (no silent coercion / no fallback).
 */
export function validateSettingsVersion(
  value: unknown,
  mode: ArtworkMode,
  supported: typeof SUPPORTED_SETTINGS_VERSIONS,
): ValidationResult<number> {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isInteger(n) || n <= 0) {
    return fail('settingsVersion must be a positive integer');
  }
  if (!supported[mode].includes(n)) {
    return fail(
      `unsupported settingsVersion ${n} for mode "${mode}" (supported: ${supported[mode].join(', ')})`,
    );
  }
  return ok(n);
}

/* ── Settings JSON shape ───────────────────────────────────────────────────── */

/** Keys that renderer settings may use, per mode. Unknown keys are rejected. */
export const ALLOWED_SETTINGS_KEYS: Record<ArtworkMode, ReadonlySet<string>> = {
  binary: new Set([
    'density', 'charSize', 'brightness', 'contrast', 'threshold', 'charSpacing',
    'opacity', 'charColor', 'bgColor', 'isInverted', 'quality',
    'useCustomChars', 'customChars',
  ]),
  'color-ascii': new Set([
    'mode', 'density', 'quality', 'columnsOverride', 'charSize', 'charSpacing',
    'fontFamily', 'charset', 'uniformChar', 'uniformVisibility', 'brightness',
    'contrast', 'gamma', 'shadowLift', 'saturation', 'colorMode', 'customColor',
    'bgColor', 'threshold', 'dither',
  ]),
  'uniform-character': new Set([
    'mode', 'charSize', 'uniformChar', 'uniformVisibility', 'density',
    'contrast', 'brightness', 'charSpacing',
  ]),
};

/** Only these JSON types may appear anywhere inside settings. */
function isSafeJsonScalar(v: unknown): boolean {
  return (
    v === null ||
    typeof v === 'string' ||
    typeof v === 'number' ||
    typeof v === 'boolean'
  );
}

/**
 * Structural validation of the settings JSON object:
 *   - must be a JSON object (not array/scalar),
 *   - no unknown keys for the given mode,
 *   - values limited to safe JSON scalars (arrays of scalars also allowed for
 *     future-proofing), sizes bounded to keep rows small.
 */
export function validateSettingsJson(
  value: unknown,
  mode: ArtworkMode,
): ValidationResult<Record<string, unknown>> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return fail('settings must be a JSON object');
  }
  const settings = value as Record<string, unknown>;
  const allowed = ALLOWED_SETTINGS_KEYS[mode];

  const serialized = JSON.stringify(settings);
  if (serialized === undefined) return fail('settings must be JSON-serializable');
  if (serialized.length > 8192) return fail('settings JSON exceeds 8 KiB');

  for (const key of Object.keys(settings)) {
    if (!allowed.has(key)) {
      return fail(`unknown settings field "${key}" for mode "${mode}"`);
    }
    const v = settings[key];
    if (Array.isArray(v)) {
      if (v.length > 256) return fail(`settings field "${key}" exceeds 256 entries`);
      if (!v.every(isSafeJsonScalar)) {
        return fail(`settings field "${key}" must contain only JSON scalars`);
      }
    } else if (!isSafeJsonScalar(v)) {
      return fail(`settings field "${key}" must be a JSON scalar`);
    }
  }
  return ok(settings);
}

/* ── Create payload (multipart/form-data) ──────────────────────────────────── */

export interface CreateArtworkFields {
  mode: ArtworkMode;
  title: string;
  description: string | null;
  settings: Record<string, unknown>;
  settingsVersion: number;
  file: Blob;
}

/**
 * Assemble and validate all fields of a POST /artworks multipart payload.
 * Field parsing (FormData extraction) is the handler's job; this validates the
 * extracted pieces as a whole. The PNG itself is validated in Phase 2
 * (signature + decode + dimensions) before persistence.
 */
export function validateCreateArtworkFields(
  fields: Partial<CreateArtworkFields>,
  supported: typeof SUPPORTED_SETTINGS_VERSIONS,
): ValidationResult<CreateArtworkFields> {
  if (!fields.file || typeof fields.file.size !== 'number') {
    return fail('file is required');
  }
  const mode = validateMode(fields.mode);
  if (!mode.ok) return mode;

  const title = validateTitle(fields.title);
  if (!title.ok) return title;

  const description = validateDescription(fields.description);
  if (!description.ok) return description;

  const settingsVersion = validateSettingsVersion(fields.settingsVersion, mode.value, supported);
  if (!settingsVersion.ok) return settingsVersion;

  const settings = validateSettingsJson(fields.settings, mode.value);
  if (!settings.ok) return settings;

  return ok({
    mode: mode.value,
    title: title.value,
    description: description.value,
    settings: settings.value,
    settingsVersion: settingsVersion.value,
    file: fields.file,
  });
}

/* ── Update payload (PATCH) ────────────────────────────────────────────────── */

export interface UpdateArtworkFields {
  title?: string;
  description?: string | null;
  visibility?: ArtworkVisibility;
}

/**
 * Validate a PATCH body. At least one field must be present; unknown fields
 * are rejected. `null` description clears it. Cannot be used to change
 * mode/settings/status — those are immutable through the API.
 */
export function validateUpdateArtworkFields(
  value: unknown,
): ValidationResult<UpdateArtworkFields> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return fail('request body must be a JSON object');
  }
  const body = value as Record<string, unknown>;
  const allowed = new Set(['title', 'description', 'visibility']);
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) return fail(`unknown field "${key}"`);
  }
  if (Object.keys(body).length === 0) {
    return fail('request body must contain at least one of: title, description, visibility');
  }

  const result: UpdateArtworkFields = {};
  if ('title' in body) {
    const title = validateTitle(body.title);
    if (!title.ok) return title;
    result.title = title.value;
  }
  if ('description' in body) {
    const description = validateDescription(body.description);
    if (!description.ok) return description;
    result.description = description.value;
  }
  if ('visibility' in body) {
    const visibility = validateVisibility(body.visibility);
    if (!visibility.ok) return visibility;
    result.visibility = visibility.value;
  }
  return ok(result);
}

/* ── Public metadata sanitizer ─────────────────────────────────────────────── */

import type { ArtworkPublicMetadata } from './types.ts';

/**
 * Build the safe public metadata response from a database row.
 * Allowlist-based: sensitive fields (management_secret_hash, storage_path,
 * status, deleted_at, internal columns) are excluded by construction, not by
 * deletion — so adding a sensitive column to the table can never leak through
 * an unchanged sanitizer.
 */
export function sanitizeArtworkMetadata(row: {
  id: string;
  title: string;
  description: string | null;
  mode: string;
  visibility: string;
  mime_type: string;
  width: number;
  height: number;
  settings_version: number;
  settings: unknown;
  created_at: string;
  updated_at: string;
}): ArtworkPublicMetadata {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    mode: row.mode as ArtworkMode,
    visibility: row.visibility as ArtworkVisibility,
    mimeType: 'image/png',
    width: row.width,
    height: row.height,
    settingsVersion: row.settings_version,
    settings: (row.settings ?? {}) as Record<string, unknown>,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    artworkUrl: `/artwork/${row.id}`,
    embedUrl: `/embed/${row.id}`,
    imageUrl: `/functions/v1/artwork-media/${row.id}`,
  };
}
