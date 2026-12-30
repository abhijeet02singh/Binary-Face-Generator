/**
 * Client-side PNG pre-upload validation.
 *
 * Verifies at runtime that a captured Blob is a real, decodable PNG BEFORE
 * it is attached to the share-upload FormData:
 *   1. PNG signature (magic bytes 89 50 4E 47 0D 0A 1A 0A)
 *   2. IHDR chunk present with sane dimensions
 *
 * This is a pre-flight convenience only — the Edge Function independently
 * re-validates signature, decode, dimensions and size server-side.
 */

export interface ClientPngInfo {
  width: number;
  height: number;
  sizeBytes: number;
}

export interface ClientPngValidationResult {
  ok: boolean;
  error?: string;
  info?: ClientPngInfo;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

/** Backend limits (mirrored from _shared/pngValidation.ts). */
export const MAX_DIMENSION_PX = 20_000;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export async function validateClientPng(blob: Blob): Promise<ClientPngValidationResult> {
  if (!(blob instanceof Blob)) {
    return { ok: false, error: 'Captured artwork is not an image Blob.' };
  }
  if (blob.size === 0) {
    return { ok: false, error: 'Captured artwork is empty.' };
  }
  if (blob.size > MAX_FILE_BYTES) {
    return { ok: false, error: 'Captured artwork exceeds the 50 MiB upload limit.' };
  }

  const head = new Uint8Array(await blob.slice(0, 33).arrayBuffer());
  if (head.length < 24) {
    return { ok: false, error: 'Captured artwork is too small to be a PNG.' };
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (head[i] !== PNG_SIGNATURE[i]) {
      return { ok: false, error: 'Captured artwork is not a valid PNG file.' };
    }
  }

  // IHDR length (bytes 8-11) must be 13, type (12-15) must be "IHDR".
  const ihdrLen = (head[8] << 24) | (head[9] << 16) | (head[10] << 8) | head[11];
  const ihdrType = String.fromCharCode(head[12], head[13], head[14], head[15]);
  if (ihdrLen !== 13 || ihdrType !== 'IHDR') {
    return { ok: false, error: 'Captured PNG has an invalid IHDR chunk.' };
  }

  const width = (head[16] << 24) | (head[17] << 16) | (head[18] << 8) | head[19];
  const height = (head[20] << 24) | (head[21] << 16) | (head[22] << 8) | head[23];
  if (width < 1 || height < 1 || width > MAX_DIMENSION_PX || height > MAX_DIMENSION_PX) {
    return {
      ok: false,
      error: `Captured PNG dimensions ${width}×${height} are outside allowed limits.`,
    };
  }

  return {
    ok: true,
    info: { width, height, sizeBytes: blob.size },
  };
}
