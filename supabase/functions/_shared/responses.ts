/**
 * Consistent JSON response helpers for the artwork API.
 *
 * Every response — success or error — uses the same envelope:
 *   success: { "data": ... }
 *   error:   { "error": { "code", "message", "details?" } }
 *
 * Security notes:
 *   - `Cache-Control: no-store` on metadata responses so artwork URLs do not
 *     linger in shared caches after revocation.
 *   - Error messages never echo secrets or raw internal values.
 */

import type { ApiErrorBody, ApiErrorCode, ApiSuccessBody } from './types.ts';

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
} as const;

export function jsonResponse<T>(
  body: ApiSuccessBody<T>,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store', ...(extraHeaders ?? {}) },
  });
}

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNSUPPORTED_SETTINGS_VERSION: 400,
  UNSUPPORTED_MEDIA_TYPE: 415,
  PAYLOAD_TOO_LARGE: 413,
  NOT_FOUND: 404,
  GONE: 410,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_IMPLEMENTED: 501,
  INTERNAL_ERROR: 500,
};

export function errorResponse(
  code: ApiErrorCode,
  message: string,
  details?: Record<string, string>,
  extraHeaders?: Record<string, string>,
): Response {
  const body: ApiErrorBody = { error: { code, message, ...(details ? { details } : {}) } };
  return new Response(JSON.stringify(body), {
    status: STATUS_BY_CODE[code],
    headers: { ...JSON_HEADERS, 'Cache-Control': 'no-store', ...(extraHeaders ?? {}) },
  });
}

/** 404 with a deliberately generic body (does not reveal why a row is absent). */
export function notFoundResponse(extraHeaders?: Record<string, string>): Response {
  return errorResponse('NOT_FOUND', 'Artwork not found.', undefined, extraHeaders);
}

/** 410 for revoked (deleted) artworks — indistinguishable from 404 to callers. */
export function goneResponse(extraHeaders?: Record<string, string>): Response {
  return errorResponse('GONE', 'Artwork not found.', undefined, extraHeaders);
}

/** Documented placeholder response for Phase-2-dependent operations. */
export function notImplementedResponse(what: string): Response {
  return errorResponse(
    'NOT_IMPLEMENTED',
    `${what} is not implemented yet; it depends on the Phase 2 Storage layer.`,
  );
}

export function internalErrorResponse(extraHeaders?: Record<string, string>): Response {
  return errorResponse('INTERNAL_ERROR', 'Internal server error.', undefined, extraHeaders);
}
