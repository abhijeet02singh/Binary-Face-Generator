/**
 * Image upload state management with validation, object-URL lifecycle and
 * decoded image metadata.
 */

import { useState, useCallback, useRef, useEffect } from 'react';
import type { UploadedImage } from '../types';
import {
  validateImageFile,
  ImageValidationError,
  formatBytes,
} from '../utils/imageUtils';

export interface UseImageUploadResult {
  uploaded: UploadedImage | null;
  error: string | null;
  isDecoding: boolean;
  selectFile: (file: File) => Promise<void>;
  selectBlob: (blob: Blob, name: string) => Promise<void>;
  clear: () => void;
  clearError: () => void;
}

export function useImageUpload(): UseImageUploadResult {
  const [uploaded, setUploaded] = useState<UploadedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDecoding, setIsDecoding] = useState(false);
  const objectUrlRef = useRef<string | null>(null);

  // Revoke the current object URL when unmounting or replacing.
  const revokeCurrent = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  useEffect(() => revokeCurrent, [revokeCurrent]);

  const selectBlob = useCallback(
    async (blob: Blob, name: string) => {
      setError(null);
      setIsDecoding(true);
      try {
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        // Decode to read natural dimensions (and fail loudly on bad files).
        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () =>
            reject(new ImageValidationError('The image could not be decoded. Try a different file.'));
          img.src = url;
        });

        setUploaded({
          src: url,
          name,
          width: img.naturalWidth,
          height: img.naturalHeight,
          sizeKB: Math.round(blob.size / 1024),
        });
      } catch (err) {
        revokeCurrent();
        setError(err instanceof Error ? err.message : 'Failed to load the selected image.');
        setUploaded(null);
      } finally {
        setIsDecoding(false);
      }
    },
    [revokeCurrent],
  );

  const selectFile = useCallback(
    async (file: File) => {
      try {
        validateImageFile(file);
      } catch (err) {
        setError(err instanceof ImageValidationError ? err.message : 'Invalid file.');
        return;
      }
      await selectBlob(file, file.name);
    },
    [selectBlob],
  );

  const clear = useCallback(() => {
    revokeCurrent();
    setUploaded(null);
    setError(null);
  }, [revokeCurrent]);

  const clearError = useCallback(() => setError(null), []);

  return { uploaded, error, isDecoding, selectFile, selectBlob, clear, clearError };
}

export { formatBytes };
