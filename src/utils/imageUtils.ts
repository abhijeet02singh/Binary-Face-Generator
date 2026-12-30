/**
 * Image loading and validation utilities.
 */

export const ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'] as const;
export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

export class ImageValidationError extends Error {}

/** Validate a File before decoding. Throws ImageValidationError with a helpful message. */
export function validateImageFile(file: File): void {
  if (!ACCEPTED_TYPES.includes(file.type as (typeof ACCEPTED_TYPES)[number])) {
    throw new ImageValidationError(
      `"${file.name}" is not a supported image. Please choose a JPG, PNG or WebP file.`,
    );
  }
  if (file.size === 0) {
    throw new ImageValidationError(`"${file.name}" is empty (0 bytes). The file may be corrupted.`);
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new ImageValidationError(
      `"${file.name}" is ${formatBytes(file.size)}, which exceeds the 20 MB limit.`,
    );
  }
}

/** Decode a File (or Blob) into an HTMLImageElement. Revocation is the caller's job. */
export function fileToImage(file: File | Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new ImageValidationError('The image could not be decoded. It may be corrupted or an unsupported format.'));
    };
    img.src = url;
  });
}

/** Decode an arbitrary URL (object URL, data URL, or remote) into an image. */
export function urlToImage(src: string, crossOrigin = false): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new ImageValidationError(`Failed to load image from "${src.slice(0, 64)}".`));
    img.src = src;
  });
}

/** Human-readable byte size, e.g. "1.4 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Sanitize a file name for use inside an exported file name. */
export function sanitizeFileName(name: string): string {
  const base = name.replace(/\.[^./\\]+$/, '');
  const clean = base.replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
  return clean.length > 0 ? clean.slice(0, 48) : 'portrait';
}
