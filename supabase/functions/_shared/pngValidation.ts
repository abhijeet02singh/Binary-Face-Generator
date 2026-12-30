/**
 * PNG file validation for the artwork API (Deno & browser compatible).
 *
 * Reads the PNG signature and IHDR chunk directly from `Uint8Array` bytes
 * without relying on browser DOM APIs (`Image`, `URL.createObjectURL`).
 */

/** PNG signature header: 0x89 50 4E 47 0D 0A 1A 0A */
const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

/** Maximum allowed file size (50MiB, matches Supabase Storage limit). */
export const MAX_ARTWORK_BYTES = 50 * 1024 * 1024;
export const MAX_PNG_DIMENSION = 20_000;
const MIN_IHDR_BYTES = 33; // 8-byte signature + 4 len + 4 'IHDR' + 13 data + 4 CRC

/**
 * Extract PNG dimensions directly from the IHDR chunk in `Uint8Array` bytes.
 * Returns null if the signature or IHDR chunk is invalid/truncated.
 */
export function extractPngDimensionsFromBytes(
  bytes: Uint8Array,
): { width: number; height: number } | null {
  if (bytes.byteLength < MIN_IHDR_BYTES) return null;

  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return null;
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ihdrLength = view.getUint32(8, false);
  if (ihdrLength !== 13) return null;

  // Bytes 12..15 must be ASCII "IHDR"
  if (
    bytes[12] !== 0x49 ||
    bytes[13] !== 0x48 ||
    bytes[14] !== 0x44 ||
    bytes[15] !== 0x52
  ) {
    return null;
  }

  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width < 1 || height < 1 || width > MAX_PNG_DIMENSION || height > MAX_PNG_DIMENSION) {
    return null;
  }

  return { width, height };
}

/**
 * Extract PNG dimensions from a Blob/File using Deno-compatible byte inspection.
 * Returns null if the file is not a valid PNG.
 */
export async function extractPngDimensions(
  file: Blob,
): Promise<{ width: number; height: number } | null> {
  if (file.size < MIN_IHDR_BYTES) return null;
  const header = new Uint8Array(await file.slice(0, MIN_IHDR_BYTES).arrayBuffer());
  return extractPngDimensionsFromBytes(header);
}

/**
 * Validate PNG signature and IHDR header bytes.
 */
export function validatePngSignature(bytes: Uint8Array): boolean {
  return extractPngDimensionsFromBytes(bytes) !== null;
}

/**
 * Determine MIME type for validated PNGs.
 */
export function getPngMimeType(): string {
  return 'image/png';
}

/**
 * Validate the complete file payload for artwork storage.
 *
 * Rules enforced:
 * - File size between 1 byte and 50 MiB
 * - Valid PNG signature (89 50 4E 47 0D 0A 1A 0A)
 * - Valid IHDR chunk with dimensions between 1 and 20,000 px
 */
export async function validateArtworkFile(file: Blob): Promise<{
  valid: boolean;
  mimeType: string;
  size: number;
  width: number;
  height: number;
  error?: string;
}> {
  const size = file.size;

  if (size <= 0 || size > MAX_ARTWORK_BYTES) {
    return {
      valid: false,
      mimeType: '',
      size,
      width: 0,
      height: 0,
      error: `File size must be between 1 and ${MAX_ARTWORK_BYTES} bytes`,
    };
  }

  if (size < MIN_IHDR_BYTES) {
    return {
      valid: false,
      mimeType: '',
      size,
      width: 0,
      height: 0,
      error: 'File is not a valid PNG',
    };
  }

  const header = new Uint8Array(await file.slice(0, MIN_IHDR_BYTES).arrayBuffer());
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (header[i] !== PNG_SIGNATURE[i]) {
      return {
        valid: false,
        mimeType: '',
        size,
        width: 0,
        height: 0,
        error: 'File is not a valid PNG',
      };
    }
  }

  const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
  const ihdrLength = view.getUint32(8, false);
  const isIhdr =
    header[12] === 0x49 &&
    header[13] === 0x48 &&
    header[14] === 0x44 &&
    header[15] === 0x52;

  if (ihdrLength !== 13 || !isIhdr) {
    return {
      valid: false,
      mimeType: '',
      size,
      width: 0,
      height: 0,
      error: 'File is not a valid PNG',
    };
  }

  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);

  if (width < 1 || width > MAX_PNG_DIMENSION || height < 1 || height > MAX_PNG_DIMENSION) {
    return {
      valid: false,
      mimeType: '',
      size,
      width,
      height,
      error: `Dimensions must be between 1 and ${MAX_PNG_DIMENSION}px (got ${width}x${height})`,
    };
  }

  return {
    valid: true,
    mimeType: 'image/png',
    size,
    width,
    height,
  };
}

/**
 * Byte count string formatter for logging.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}
