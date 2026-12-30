/**
 * Re-export all shared utilities for convenient importing.
 */
export {
  validateMode,
  validateTitle,
  validateDescription,
  validateSettingsJson,
  validateCreateArtworkFields,
  validateUpdateArtworkFields,
} from './validation.ts';
export type { ValidationResult, UpdateArtworkFields, CreateArtworkFields } from './validation.ts';

export {
  generateArtworkId,
  generateManagementSecret,
  hashManagementSecret,
  verifyManagementSecret,
  timingSafeEqual,
  extractManagementSecret,
} from './security.ts';

export { jsonResponse, errorResponse, notFoundResponse, goneResponse, notImplementedResponse, internalErrorResponse } from './responses.ts';
export type { ApiSuccessBody, ApiErrorBody, ApiErrorCode } from './types.ts';

export { handlePreflight, corsHeaders } from './cors.ts';

import { HttpError, NotFoundError, GoneError, UnauthorizedError, ForbiddenError, ValidationError, NotFoundMode, NotImplementedError } from './errors.ts';
export { HttpError, NotFoundError, GoneError, UnauthorizedError, ForbiddenError, ValidationError, NotFoundMode, NotImplementedError };
