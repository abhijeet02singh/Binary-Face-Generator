/**
 * HTTP error class for use inside Edge Functions.
 * Throws are caught by the wrapper and translated to error responses.
 */

export class HttpError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string = 'INTERNAL_ERROR', status: number = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

/** 404-style errors mapped to stable codes for external callers. */
export const NotFoundError = new HttpError('Artwork not found.', 'NOT_FOUND', 404);
export const GoneError = new HttpError('Artwork not found.', 'GONE', 404);
export const UnauthorizedError = new HttpError('Management secret required.', 'UNAUTHORIZED', 401);
export const ForbiddenError = new HttpError('Invalid management secret.', 'FORBIDDEN', 403);
export const ValidationError = new HttpError('Validation failed.', 'VALIDATION_ERROR', 400);
export const NotFoundMode = new HttpError('unsupported settingsVersion', 'UNSUPPORTED_SETTINGS_VERSION', 400);
export const NotImplementedError = new HttpError('Storage layer not configured.', 'NOT_IMPLEMENTED', 501);