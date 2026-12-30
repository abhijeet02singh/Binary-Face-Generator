/**
 * CORS handling for Netlify Functions.
 *
 * Reads ALLOWED_ORIGINS from `process.env.ALLOWED_ORIGINS` (comma-separated).
 * Never falls back to wildcard `*`.
 */

const DEFAULT_DEV_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:4173',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:4173',
];

export function getAllowedOrigins(): string[] {
  const configured = process.env.ALLOWED_ORIGINS;
  if (configured && configured.trim().length > 0) {
    return configured
      .split(',')
      .map((o) => o.trim())
      .filter((o) => o.length > 0 && o !== '*');
  }
  return DEFAULT_DEV_ORIGINS;
}

export function corsHeaders(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-management-secret',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && getAllowedOrigins().includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

export function handlePreflight(request: Request): Response {
  const headers = corsHeaders(request.headers.get('Origin'));
  return new Response(null, { status: 204, headers });
}
